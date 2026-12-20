import { addMs, systemClock } from "@rp/core";
import type { Db } from "../db";
import { DAY_MS, ageHours } from "./common";

export const PLAN_PRICE_USD = { MONTHLY: 10, YEARLY: 110 } as const;
/** Paddle subscription states that still pay (or are retrying a payment). */
export const LIVE_SUB_STATUSES = ["ACTIVE", "TRIALING", "PAST_DUE"];

/** Monthly recurring revenue in USD: yearly plans count as 1/12 of their price. */
export function monthlyRevenue(subs: readonly { planType: string | null }[]): number {
  const total = subs.reduce((s, x) => s + (x.planType === "YEARLY" ? PLAN_PRICE_USD.YEARLY / 12 : PLAN_PRICE_USD.MONTHLY), 0);
  return Math.round(total * 100) / 100;
}

export interface DayCount { day: string; count: number }

/** Rows per calendar day (UTC) for the last `days` days, oldest first; days with nothing stay at 0. */
export function dailyCounts(rows: readonly { createdAt: Date }[], now: Date, days = 14): DayCount[] {
  const out: DayCount[] = [];
  for (let i = days - 1; i >= 0; i--) out.push({ day: addMs(now, -i * DAY_MS).toISOString().slice(0, 10), count: 0 });
  const byDay = new Map(out.map((d) => [d.day, d]));
  for (const r of rows) { const d = byDay.get(r.createdAt.toISOString().slice(0, 10)); if (d) d.count++; }
  return out;
}

export interface QueueStat { key: string; label: string; href: string; count: number; oldestHours: number | null }

const oldest = { orderBy: { createdAt: "asc" as const }, select: { createdAt: true } };

/**
 * Reviews/replies the moderation page shows under "Waiting for you". Keyed on `state`: a staff decision changes `state` but can
 * leave the workflow `status` OPEN, so counting by status never went down.
 */
const waitingCases = { state: "NEEDS_HUMAN" as const, trigger: { not: "USER_REPORT" as const }, status: { not: "RESOLVED" as const } };
/** The same for user reports, shown on /admin/reports. */
const reportedCases = { ...waitingCases, trigger: "USER_REPORT" as const };

/** Waiting items per admin page (sidebar badges). Counts only, one cheap query each; pages that share a link are added up. */
export async function getQueueCounts(db: Db): Promise<Record<string, number>> {
  const caseWhere = waitingCases;
  const [reviews, reported, posts, socialReports, proofs, appeals, claims, listings, approvals, media] = await Promise.all([
    db.moderationCase.count({ where: caseWhere }),
    db.moderationCase.count({ where: reportedCases }),
    db.socialPost.count({ where: { status: "PENDING" } }),
    db.socialReport.count({ where: { status: "OPEN" } }),
    db.purchaseProof.count({ where: { status: "PENDING" } }),
    db.appeal.count({ where: { status: { in: ["SUBMITTED", "IN_REVIEW"] } } }),
    db.sellerOwnershipClaim.count({ where: { status: { in: ["PENDING", "CONTESTED"] } } }),
    db.product.count({ where: { status: "PENDING", sellerId: { not: null } } }),
    db.staffApprovalRequest.count({ where: { status: "PENDING" } }),
    db.mediaAsset.count({ where: { status: "FAILED" } }),
  ]);
  return { "/admin/moderation": reviews, "/admin/reports": reported,"/admin/social": posts + socialReports, "/admin/proofs": proofs, "/admin/appeals": appeals, "/admin/seller-claims": claims, "/admin/product-approvals": listings, "/admin/approvals": approvals, "/admin/media": media };
}

/** Everything the admin home shows: work waiting in each queue, platform growth, integrity and revenue. Counts only. */
export async function getAdminDashboard(db: Db, now = systemClock.now()) {
  const d1 = addMs(now, -DAY_MS), d7 = addMs(now, -7 * DAY_MS), d14 = addMs(now, -14 * DAY_MS), d30 = addMs(now, -30 * DAY_MS);
  const q = async (key: string, label: string, href: string, count: Promise<number>, first: Promise<{ createdAt: Date } | null>): Promise<QueueStat> => {
    const [n, f] = await Promise.all([count, first]);
    return { key, label, href, count: n, oldestHours: n ? ageHours(f?.createdAt, now) : null };
  };
  const caseWhere = waitingCases;
  const appealWhere = { status: { in: ["SUBMITTED", "IN_REVIEW"] as ("SUBMITTED" | "IN_REVIEW")[] } };
  const claimWhere = { status: { in: ["PENDING", "CONTESTED"] as ("PENDING" | "CONTESTED")[] } };
  const listingWhere = { status: "PENDING" as const, sellerId: { not: null } };

  const queues = await Promise.all([
    q("reviews", "Reviews to moderate", "/admin/moderation", db.moderationCase.count({ where: caseWhere }), db.moderationCase.findFirst({ where: caseWhere, ...oldest })),
    q("reported", "Reported reviews", "/admin/reports", db.moderationCase.count({ where: reportedCases }), db.moderationCase.findFirst({ where: reportedCases, ...oldest })),
    q("posts", "Posts & reels waiting", "/admin/social", db.socialPost.count({ where: { status: "PENDING" } }), db.socialPost.findFirst({ where: { status: "PENDING" }, ...oldest })),
    q("socialReports", "Reported posts/comments", "/admin/social", db.socialReport.count({ where: { status: "OPEN" } }), db.socialReport.findFirst({ where: { status: "OPEN" }, ...oldest })),
    q("proofs", "Purchase proofs", "/admin/proofs", db.purchaseProof.count({ where: { status: "PENDING" } }), db.purchaseProof.findFirst({ where: { status: "PENDING" }, ...oldest })),
    q("appeals", "Appeals", "/admin/appeals", db.appeal.count({ where: appealWhere }), db.appeal.findFirst({ where: appealWhere, orderBy: { submittedAt: "asc" }, select: { submittedAt: true } }).then((a) => (a ? { createdAt: a.submittedAt } : null))),
    q("claims", "Seller claims", "/admin/seller-claims", db.sellerOwnershipClaim.count({ where: claimWhere }), db.sellerOwnershipClaim.findFirst({ where: claimWhere, ...oldest })),
    q("listings", "Product listings", "/admin/product-approvals", db.product.count({ where: listingWhere }), db.product.findFirst({ where: listingWhere, ...oldest })),
    q("approvals", "Two-person approvals", "/admin/approvals", db.staffApprovalRequest.count({ where: { status: "PENDING" } }), db.staffApprovalRequest.findFirst({ where: { status: "PENDING" }, ...oldest })),
    q("media", "Failed media", "/admin/media", db.mediaAsset.count({ where: { status: "FAILED" } }), db.mediaAsset.findFirst({ where: { status: "FAILED" }, ...oldest })),
  ]);

  const [usersTotal, users1d, users7d, suspended, reviews7d, posts7d, reportsOpen, submitted30, rejected30, warnings, subs, cancelling] = await Promise.all([
    db.user.count({ where: { status: "ACTIVE" } }),
    db.user.count({ where: { createdAt: { gte: d1 } } }),
    db.user.count({ where: { createdAt: { gte: d7 } } }),
    db.user.count({ where: { status: { in: ["SUSPENDED", "BANNED"] } } }),
    db.review.count({ where: { createdAt: { gte: d7 } } }),
    db.socialPost.count({ where: { createdAt: { gte: d7 } } }),
    db.report.count({ where: { status: "OPEN" } }),
    db.review.count({ where: { createdAt: { gte: d30 } } }),
    db.review.count({ where: { createdAt: { gte: d30 }, status: { in: ["REJECTED", "REMOVED"] } } }),
    db.seller.count({ where: { warningText: { not: null } } }),
    db.billingSubscription.findMany({ where: { status: { in: LIVE_SUB_STATUSES } }, select: { planType: true, status: true } }),
    db.billingSubscription.count({ where: { status: { in: LIVE_SUB_STATUSES }, cancelAt: { not: null } } }),
  ]);

  const recent = { where: { createdAt: { gte: d14 } }, select: { createdAt: true }, take: 50_000 } as const;
  const [signups, newReviews, newPosts] = await Promise.all([db.user.findMany(recent), db.review.findMany(recent), db.socialPost.findMany(recent)]);

  return {
    queues,
    waiting: queues.reduce((s, x) => s + x.count, 0),
    users: { active: usersTotal, new24h: users1d, new7d: users7d, suspended },
    content: { reviews7d, posts7d, reportsOpen },
    integrity: { submitted30, rejected30, rejectRate: submitted30 ? Math.round((rejected30 / submitted30) * 1000) / 10 : 0, warnings },
    revenue: { mrr: monthlyRevenue(subs), live: subs.length, pastDue: subs.filter((s) => s.status === "PAST_DUE").length, cancelling },
    signups: dailyCounts(signups, now),
    reviewsDaily: dailyCounts(newReviews, now),
    postsDaily: dailyCounts(newPosts, now),
  };
}
export type AdminDashboard = Awaited<ReturnType<typeof getAdminDashboard>>;
