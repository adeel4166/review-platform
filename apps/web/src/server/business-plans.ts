import { addMs, assertAuditMetadataClean, systemClock } from "@rp/core";
import type { Prisma } from "@rp/db";
import { z } from "zod";
import type { Db } from "./db";
import { HttpError } from "./http";
import { requireTwoFactor, type Actor } from "./session";

const DAY = 24 * 60 * 60 * 1000;
const isAdmin = (a: Actor) => a.role === "admin" || a.role === "super_admin";

export const adminPlanAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setPlan"), sellerId: z.string().min(1).max(64), plan: z.enum(["FREE", "PRO"]), months: z.number().int().min(1).max(36).optional() }).strict(),
  z.object({ action: z.literal("sponsor"), productId: z.string().min(1).max(64), days: z.number().int().min(0).max(365) }).strict(),
]);

/** PRO only while paid up: a lapsed planUntil falls back to FREE without any job having to run. */
export function effectivePlan(s: { plan: string; planUntil: Date | null }, now = systemClock.now()): "FREE" | "PRO" {
  return s.plan === "PRO" && (!s.planUntil || s.planUntil > now) ? "PRO" : "FREE";
}

function audit(tx: Db, actor: Actor, action: string, entityType: string, entityId: string, metadata: Prisma.InputJsonValue) {
  assertAuditMetadataClean(metadata);
  return tx.auditLog.create({ data: { actorType: isAdmin(actor) ? "STAFF" : "USER", actorId: actor.id, action, entityType, entityId, metadata } });
}

/** A business OWNER asks for Pro. An admin activates it after payment (no payment provider is wired in yet). */
export async function requestUpgrade(db: Db, actor: Actor, sellerId: string, now = systemClock.now()) {
  const member = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { role: true } });
  if (member?.role !== "OWNER") throw new HttpError(403, "forbidden", "Only the business owner can change the plan");
  const seller = await db.seller.findUnique({ where: { id: sellerId }, select: { plan: true, planUntil: true, status: true } });
  if (!seller || seller.status === "CLOSED") throw new HttpError(404, "not_found", "Business not found");
  if (effectivePlan(seller, now) === "PRO") throw new HttpError(409, "already_pro", "This business is already on Pro");
  await db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    await tx.seller.update({ where: { id: sellerId }, data: { planRequestedAt: now } });
    await audit(tx, actor, "seller.plan_requested", "Seller", sellerId, { plan: "PRO" });
  });
  return { requested: true };
}

/** Admin: set a business's plan (PRO for N months, or back to FREE) or sponsor a product for N days (0 = stop). Audited. */
export async function applyAdminPlanAction(db: Db, actor: Actor, input: z.infer<typeof adminPlanAction>, now = systemClock.now()) {
  if (!isAdmin(actor)) throw new HttpError(403, "forbidden", "Admin access required");
  requireTwoFactor(actor);
  if (input.action === "setPlan") {
    const seller = await db.seller.findUnique({ where: { id: input.sellerId }, select: { id: true } });
    if (!seller) throw new HttpError(404, "not_found", "Business not found");
    const planUntil = input.plan === "PRO" ? addMs(now, (input.months ?? 1) * 30 * DAY) : null;
    await db.$transaction(async (t) => {
      const tx = t as unknown as Db;
      await tx.seller.update({ where: { id: input.sellerId }, data: { plan: input.plan, planUntil, planRequestedAt: null } });
      await audit(tx, actor, "seller.plan_set", "Seller", input.sellerId, { plan: input.plan, months: input.plan === "PRO" ? input.months ?? 1 : 0 });
    });
    return { sellerId: input.sellerId, plan: input.plan, planUntil };
  }
  const product = await db.product.findUnique({ where: { id: input.productId }, select: { id: true, status: true, seller: { select: { status: true } } } });
  if (!product) throw new HttpError(404, "not_found", "Product not found");
  if (input.days > 0 && (product.status !== "ACTIVE" || product.seller?.status !== "VERIFIED")) {
    throw new HttpError(409, "not_sponsorable", "Only live products of verified businesses can be sponsored");
  }
  const sponsoredUntil = input.days > 0 ? addMs(now, input.days * DAY) : null;
  await db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    await tx.product.update({ where: { id: input.productId }, data: { sponsoredUntil } });
    await audit(tx, actor, "product.sponsored", "Product", input.productId, { days: input.days });
  });
  return { productId: input.productId, sponsoredUntil };
}

/** Admin overview: pending upgrade requests, current Pro businesses, active sponsorships. */
export async function adminPlanOverview(db: Db, now = systemClock.now()) {
  const [requests, pro, sponsored, unmatched] = await Promise.all([
    db.seller.findMany({ where: { planRequestedAt: { not: null } }, orderBy: { planRequestedAt: "asc" }, take: 100, select: { id: true, name: true, slug: true, status: true, planRequestedAt: true } }),
    db.seller.findMany({ where: { plan: "PRO", OR: [{ planUntil: null }, { planUntil: { gt: now } }] }, orderBy: { planUntil: "asc" }, take: 200, select: { id: true, name: true, slug: true, planUntil: true } }),
    db.product.findMany({ where: { sponsoredUntil: { gt: now } }, orderBy: { sponsoredUntil: "asc" }, take: 200, select: { id: true, name: true, slug: true, sponsoredUntil: true, seller: { select: { name: true } } } }),
    // Verified provider webhooks we could not tie to a checkout: an admin checks them in the provider dashboard and activates manually.
    db.billingEvent.findMany({ where: { outcome: "UNMATCHED" }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, provider: true, providerEventId: true, type: true, createdAt: true } }),
  ]);
  return { requests, pro, sponsored, unmatched };
}

/** Counts one shopper click for today's UTC bucket (called after bot / repeat filtering). Never throws into the redirect. */
export async function recordClickDay(db: Db, productId: string, now = systemClock.now()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  await db.productClickDaily.upsert({ where: { productId_day: { productId, day } }, create: { productId, day, clicks: 1 }, update: { clicks: { increment: 1 } } }).catch(() => undefined);
}

/**
 * Seller analytics. Everyone gets totals; Pro adds 30-day daily clicks and reviews plus a per-product breakdown.
 * Only the business's own products, counted from moderated public data and de-duplicated clicks.
 */
export async function sellerAnalytics(db: Db, sellerId: string, plan: "FREE" | "PRO", now = systemClock.now()) {
  const products = await db.product.findMany({
    where: { sellerId, status: { in: ["ACTIVE", "ARCHIVED"] } },
    select: { id: true, name: true, slug: true, status: true, ratingAverage: true, ratingCount: true, reviewCount: true, outboundClicks: true },
    orderBy: { reviewCount: "desc" },
    take: 500,
  });
  const ids = products.map((p) => p.id);
  const ratingCount = products.reduce((n, p) => n + p.ratingCount, 0);
  const ratingSum = products.reduce((n, p) => n + Number(p.ratingAverage) * p.ratingCount, 0);
  const [verified, published] = ids.length
    ? await Promise.all([
        db.review.count({ where: { productId: { in: ids }, status: "PUBLISHED", verifiedPurchaseAt: { not: null } } }),
        db.review.count({ where: { productId: { in: ids }, status: "PUBLISHED" } }),
      ])
    : [0, 0];
  const totals = {
    products: products.filter((p) => p.status === "ACTIVE").length,
    reviews: published,
    averageRating: ratingCount ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
    verifiedShare: published ? Math.round((verified / published) * 100) : null,
    clicks: products.reduce((n, p) => n + p.outboundClicks, 0),
  };
  if (plan !== "PRO" || !ids.length) return { plan, totals, daily: null, perProduct: null };

  const since = addMs(now, -30 * DAY);
  const [clickRows, reviewRows] = await Promise.all([
    db.productClickDaily.findMany({ where: { productId: { in: ids }, day: { gte: since } }, select: { productId: true, day: true, clicks: true } }),
    db.review.findMany({ where: { productId: { in: ids }, status: "PUBLISHED", publishedAt: { gte: since } }, select: { productId: true, publishedAt: true, rating: true } }),
  ]);
  const days: { day: string; clicks: number; reviews: number }[] = [];
  for (let i = 29; i >= 0; i--) days.push({ day: addMs(now, -i * DAY).toISOString().slice(0, 10), clicks: 0, reviews: 0 });
  const byDay = new Map(days.map((d) => [d.day, d]));
  const clicks30 = new Map<string, number>();
  const reviews30 = new Map<string, number>();
  for (const r of clickRows) {
    const d = byDay.get(r.day.toISOString().slice(0, 10));
    if (d) d.clicks += r.clicks;
    clicks30.set(r.productId, (clicks30.get(r.productId) ?? 0) + r.clicks);
  }
  for (const r of reviewRows) {
    const d = r.publishedAt ? byDay.get(r.publishedAt.toISOString().slice(0, 10)) : undefined;
    if (d) d.reviews += 1;
    reviews30.set(r.productId, (reviews30.get(r.productId) ?? 0) + 1);
  }
  const perProduct = products.map((p) => ({
    id: p.id, name: p.name, slug: p.slug, status: p.status,
    rating: p.ratingCount ? Number(p.ratingAverage) : null, reviews: p.reviewCount, clicks: p.outboundClicks,
    clicks30: clicks30.get(p.id) ?? 0, reviews30: reviews30.get(p.id) ?? 0,
  }));
  return { plan, totals, daily: days, perProduct };
}
