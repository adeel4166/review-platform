import { z } from "zod";
import { REMOVAL_REASON_CODES, systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { decidesOwn } from "../coi";
import { staffAudit } from "./common";

/** Superadmin console: edit a profile and take content down straight from the user or seller page (no report needed). */

const editText = (max: number) => z.string().trim().max(max).nullable().optional();

export const userEditInput = z.object({
  displayName: z.string().trim().min(2).max(64).optional(),
  bio: editText(500),
  removeAvatar: z.boolean().optional(),
}).strict();

export const sellerEditInput = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: editText(2000),
  websiteUrl: z.union([z.string().trim().url().max(2048).regex(/^https?:\/\//i), z.literal("")]).nullable().optional(),
  contactEmail: z.union([z.string().trim().email().max(254), z.literal("")]).nullable().optional(),
  contactPhone: editText(32),
  whatsapp: editText(32),
}).strict();

export const reviewRemoveInput = z.object({
  reasonCode: z.enum(REMOVAL_REASON_CODES),
  publicReason: z.string().trim().min(5).max(2000),
}).strict();

/** Same protection as status changes: only a super admin may touch a staff account. */
function assertMayEdit(actor: Actor, targetId: string, roles: string[]) {
  if (targetId === actor.id) return;
  if (roles.includes("SUPER_ADMIN") || (roles.length > 0 && actor.role !== "super_admin")) throw new HttpError(403, "staff_protected", "Only a super admin can change a staff account");
}

export async function editUser(db: Db, actor: Actor, userId: string, input: z.infer<typeof userEditInput>) {
  const target = await db.user.findUnique({ where: { id: userId }, select: { displayName: true, bio: true, avatarKey: true, status: true, roles: { select: { role: true } } } });
  if (!target) throw new HttpError(404, "not_found", "User not found");
  if (target.status === "DELETED") throw new HttpError(409, "deleted", "This account was deleted");
  assertMayEdit(actor, userId, target.roles.map((r) => r.role as string));
  const data = {
    ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
    ...(input.bio !== undefined ? { bio: input.bio || null } : {}),
    ...(input.removeAvatar ? { avatarKey: null } : {}),
  };
  if (!Object.keys(data).length) return { changed: false };
  await db.$transaction([
    db.user.update({ where: { id: userId }, data }),
    db.auditLog.create({ data: staffAudit(actor, "user.profile.edit", "User", userId, { fields: Object.keys(data), previousName: target.displayName, previousBio: target.bio }) }),
  ]);
  return { changed: true };
}

export async function editSeller(db: Db, actor: Actor, sellerId: string, input: z.infer<typeof sellerEditInput>) {
  const target = await db.seller.findUnique({ where: { id: sellerId }, select: { name: true, description: true, websiteUrl: true, contactEmail: true, contactPhone: true, whatsapp: true } });
  if (!target) throw new HttpError(404, "not_found", "Seller not found");
  const data: Record<string, string | null> = {};
  if (input.name !== undefined && input.name !== target.name) data.name = input.name;
  for (const k of ["description", "websiteUrl", "contactEmail", "contactPhone", "whatsapp"] as const) {
    const v = input[k];
    if (v !== undefined && (v || null) !== target[k]) data[k] = v || null;
  }
  if (!Object.keys(data).length) return { changed: false };
  await db.$transaction([
    db.seller.update({ where: { id: sellerId }, data }),
    db.auditLog.create({ data: staffAudit(actor, "seller.profile.edit", "Seller", sellerId, { previous: target, fields: Object.keys(data) }) }),
  ]);
  return { changed: true };
}

/** Takes a review down: open cases and reports close, the author is told why, ratings are recomputed by the existing outbox event. */
export async function removeReview(db: Db, actor: Actor, reviewId: string, input: z.infer<typeof reviewRemoveInput>, now = systemClock.now()) {
  const review = await db.review.findUnique({ where: { id: reviewId }, select: { authorId: true, status: true, product: { select: { sellerId: true } } } });
  if (!review) throw new HttpError(404, "not_found", "Review not found");
  if (!decidesOwn(actor)) {
    if (review.authorId === actor.id) throw new HttpError(403, "CONFLICT_OF_INTEREST", "You cannot moderate your own content");
    const sellerId = review.product.sellerId;
    if (sellerId && (await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { userId: true } }))) throw new HttpError(403, "CONFLICT_OF_INTEREST", "You are a member of this seller");
  }
  return db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    const upd = await tx.review.updateMany({ where: { id: reviewId, status: { in: ["PENDING", "PUBLISHED", "HIDDEN"] } }, data: { status: "REMOVED" } });
    if (upd.count !== 1) throw new HttpError(409, "invalid_transition", "This review is already removed or deleted");
    const open = await tx.moderationCase.findMany({ where: { reviewId, state: { in: ["PENDING", "AI_REVIEW", "NEEDS_HUMAN"] } }, select: { id: true } });
    await tx.moderationCase.updateMany({ where: { id: { in: open.map((c) => c.id) } }, data: { state: "SUPERSEDED", openReportKey: null } });
    await tx.report.updateMany({ where: { reviewId, status: "OPEN" }, data: { status: "ACTION_TAKEN", resolvedAt: now, resolvedById: actor.id } });
    // The removal notice finds the reason through the case id, or through the review id when there was no case.
    const caseId = open[0]?.id ?? null;
    await tx.enforcementAction.create({ data: { type: "CONTENT_REMOVAL", caseId, subjectUserId: review.authorId, subjectReviewId: reviewId, reasonCode: input.reasonCode, publicReason: input.publicReason, issuedById: actor.id, startsAt: now } });
    await tx.auditLog.create({ data: staffAudit(actor, "review.remove", "Review", reviewId, { reasonCode: input.reasonCode }) });
    await tx.outboxEvent.create({ data: { type: "review.removed", aggregateId: reviewId, payload: { reviewId, ...(caseId ? { caseId } : {}) } } });
    return { id: reviewId, status: "REMOVED" as const };
  });
}
