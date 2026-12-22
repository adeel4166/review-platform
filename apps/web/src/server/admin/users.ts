import { z } from "zod";
import { addMs, systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import { mediaUrlFor } from "../feed";
import type { Actor } from "../session";
import { DAY_MS, optText, pageNo, staffAudit } from "./common";

export const USER_STATUSES = ["ACTIVE", "SUSPENDED", "BANNED", "DEACTIVATED", "DELETED"] as const;
export const userSearchQuery = z.object({
  q: optText(120),
  status: z.enum(USER_STATUSES).optional().catch(undefined),
  staff: z.enum(["1"]).optional().catch(undefined),
  page: pageNo,
});
export const userStatusInput = z.object({ status: z.enum(["ACTIVE", "SUSPENDED", "BANNED"]), reason: z.string().trim().min(3).max(500) }).strict();
export const bulkStatusInput = userStatusInput.extend({ userIds: z.array(z.string().min(1).max(64)).min(1).max(100) }).strict();
export const PAGE_SIZE = 50;

/** Admin user directory: search by email, username, name or id; filter by status or staff. */
export async function searchUsers(db: Db, q: z.infer<typeof userSearchQuery>) {
  const term = q.q;
  const where = {
    AND: [
      term ? { OR: [{ id: term }, { email: { contains: term } }, { handle: { contains: term.replace(/^@/, "").toLowerCase() } }, { displayName: { contains: term } }] } : {},
      q.status ? { status: q.status } : {},
      q.staff ? { roles: { some: {} } } : {},
    ],
  };
  const [items, total] = await Promise.all([
    db.user.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      select: { id: true, email: true, handle: true, displayName: true, avatarKey: true, status: true, trustBand: true, createdAt: true, lastLoginAt: true, roles: { select: { role: true } } },
    }),
    db.user.count({ where }),
  ]);
  return { items: items.map(({ avatarKey, ...u }) => ({ ...u, avatarUrl: mediaUrlFor(avatarKey) })), total, page: q.page, pageSize: PAGE_SIZE };
}

/** Everything an admin needs to judge one account: activity, reports both ways, sessions and accounts sharing its IPs. */
export async function getUserDetail(db: Db, id: string, now = systemClock.now()) {
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, handle: true, displayName: true, bio: true, status: true, trustScore: true, trustBand: true, emailVerifiedAt: true,
      createdAt: true, lastLoginAt: true, profileCompletedAt: true, roles: { select: { role: true } }, twoFactorTotp: { select: { confirmedAt: true } },
    },
  });
  if (!user) return null;
  const [reviews, posts, filed, against, sessions, sellers, audit] = await Promise.all([
    db.review.groupBy({ by: ["status"], where: { authorId: id }, _count: { _all: true } }),
    db.socialPost.groupBy({ by: ["status"], where: { authorId: id }, _count: { _all: true } }),
    db.report.groupBy({ by: ["status"], where: { reporterId: id }, _count: { _all: true } }),
    db.report.count({ where: { review: { authorId: id } } }),
    db.userSession.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 15, select: { id: true, createdAt: true, lastSeenAt: true, revokedAt: true, revokeReason: true, ipHash: true, userAgent: true } }),
    db.sellerMember.findMany({ where: { userId: id }, select: { role: true, seller: { select: { id: true, name: true, slug: true, status: true } } } }),
    db.auditLog.findMany({ where: { entityId: id }, orderBy: { id: "desc" }, take: 20, select: { id: true, actorId: true, action: true, metadata: true, createdAt: true } }),
  ]);
  // Accounts that signed in from the same network in the last 90 days (IP hashes only, never raw IPs).
  const hashes = [...new Set(sessions.map((s) => s.ipHash).filter((h): h is string => !!h))];
  const shared = hashes.length
    ? await db.userSession.findMany({ where: { ipHash: { in: hashes }, userId: { not: id }, createdAt: { gte: addMs(now, -90 * DAY_MS) } }, distinct: ["userId"], take: 25, select: { userId: true } })
    : [];
  const linked = shared.length
    ? await db.user.findMany({ where: { id: { in: shared.map((s) => s.userId) } }, select: { id: true, handle: true, displayName: true, status: true, createdAt: true, trustBand: true } })
    : [];
  const tally = (rows: { status: string; _count: { _all: number } }[]) => Object.fromEntries(rows.map((r) => [r.status, r._count._all])) as Record<string, number>;
  return {
    user: { ...user, trustScore: user.trustScore === null ? null : Number(user.trustScore), twoFactor: !!user.twoFactorTotp?.confirmedAt, roles: user.roles.map((r) => r.role) },
    reviews: tally(reviews), posts: tally(posts), reportsFiled: tally(filed), reportsAgainst: against,
    sessions: sessions.map((s) => ({ ...s, ipHash: s.ipHash ? s.ipHash.slice(0, 10) : null })), sellers, linked, audit: audit.map((a) => ({ ...a, id: String(a.id) })),
  };
}
export type UserDetail = NonNullable<Awaited<ReturnType<typeof getUserDetail>>>;

/**
 * Suspend / ban / reactivate an account. A non-active account is signed out everywhere at once (its sessions are revoked and
 * the JWT callback rejects non-ACTIVE users). Admins cannot act on themselves, super admins, or (unless super admin) other staff.
 */
export async function setUserStatus(db: Db, actor: Actor, userId: string, input: z.infer<typeof userStatusInput>, now = systemClock.now()) {
  if (userId === actor.id) throw new HttpError(409, "self_action", "You cannot change your own account status");
  const target = await db.user.findUnique({ where: { id: userId }, select: { status: true, roles: { select: { role: true } } } });
  if (!target) throw new HttpError(404, "not_found", "User not found");
  if (target.status === "DELETED") throw new HttpError(409, "deleted", "This account was deleted");
  const roles = target.roles.map((r) => r.role as string);
  if (roles.includes("SUPER_ADMIN") || (roles.length > 0 && actor.role !== "super_admin")) throw new HttpError(403, "staff_protected", "Only a super admin can change a staff account");
  if (target.status === input.status) return { status: input.status, changed: false };
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { status: input.status } });
    if (input.status !== "ACTIVE") {
      await tx.userSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now, revokeReason: "admin_status" } });
    }
    await tx.auditLog.create({ data: staffAudit(actor, `user.status.${input.status.toLowerCase()}`, "User", userId, { from: target.status, to: input.status, reason: input.reason }) });
  });
  return { status: input.status, changed: true };
}

/** One click on a fraud cluster: applies the same status to many accounts; protected or missing accounts are skipped. */
export async function bulkSetUserStatus(db: Db, actor: Actor, input: z.infer<typeof bulkStatusInput>, now = systemClock.now()) {
  let changed = 0;
  const skipped: string[] = [];
  for (const id of [...new Set(input.userIds)]) {
    try {
      const r = await setUserStatus(db, actor, id, { status: input.status, reason: input.reason }, now);
      if (r.changed) changed++;
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      skipped.push(id);
    }
  }
  return { changed, skipped };
}

/** Signs the user out on every device without changing the account status. */
export async function revokeUserSessions(db: Db, actor: Actor, userId: string, now = systemClock.now()) {
  if (!(await db.user.findUnique({ where: { id: userId }, select: { id: true } }))) throw new HttpError(404, "not_found", "User not found");
  const r = await db.userSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now, revokeReason: "admin_revoke" } });
  await db.auditLog.create({ data: staffAudit(actor, "user.sessions.revoke", "User", userId, { sessions: r.count }) });
  return { revoked: r.count };
}
