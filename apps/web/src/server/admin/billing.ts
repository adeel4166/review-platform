import { z } from "zod";
import type { Db } from "../db";
import { LIVE_SUB_STATUSES, monthlyRevenue } from "./dashboard";
import { pageNo } from "./common";

export const billingQuery = z.object({
  status: z.enum(["live", "ACTIVE", "TRIALING", "PAST_DUE", "PAUSED", "CANCELED", "CHECKOUT_STARTED", "cancelling"]).optional().catch(undefined),
  page: pageNo,
});
const PAGE = 50;

/** Paddle dashboard link for a subscription (sandbox or live), so refunds/credits are done where the money is. */
export function paddleSubscriptionUrl(id: string, env = process.env.PADDLE_ENV) {
  return `https://${env === "production" ? "vendors" : "sandbox-vendors"}.paddle.com/subscriptions-v2/${encodeURIComponent(id)}`;
}

/** All seller subscriptions with revenue summary (MRR, plan mix, at-risk). */
export async function adminBilling(db: Db, q: z.infer<typeof billingQuery>) {
  const where = q.status === "live" ? { status: { in: LIVE_SUB_STATUSES } }
    : q.status === "cancelling" ? { status: { in: LIVE_SUB_STATUSES }, cancelAt: { not: null } }
      : q.status ? { status: q.status } : {};
  const [rows, total, live, byStatus] = await Promise.all([
    db.billingSubscription.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * PAGE, take: PAGE,
      select: { id: true, provider: true, providerSubscriptionId: true, status: true, planType: true, currentPeriodEnd: true, cancelAt: true, createdAt: true, seller: { select: { id: true, name: true, slug: true, plan: true, planUntil: true } } },
    }),
    db.billingSubscription.count({ where }),
    db.billingSubscription.findMany({ where: { status: { in: LIVE_SUB_STATUSES } }, select: { planType: true } }),
    db.billingSubscription.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return {
    items: rows.map((r) => ({ ...r, paddleUrl: r.providerSubscriptionId && r.provider === "PADDLE" ? paddleSubscriptionUrl(r.providerSubscriptionId) : null })),
    total, page: q.page, pageSize: PAGE,
    summary: {
      mrr: monthlyRevenue(live), arr: Math.round(monthlyRevenue(live) * 12 * 100) / 100, live: live.length,
      monthly: live.filter((s) => s.planType !== "YEARLY").length, yearly: live.filter((s) => s.planType === "YEARLY").length,
      byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])) as Record<string, number>,
    },
  };
}
