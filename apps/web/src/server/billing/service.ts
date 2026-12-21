import { randomBytes } from "node:crypto";
import { addMs, systemClock } from "@rp/core";
import type { Prisma } from "@rp/db";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { effectivePlan } from "../business-plans";
import { cancelPaddleSubscription, planTypeForPrice, type PaddleConfig, type PaddleEvent, type PlanType } from "./paddle";
import { isVerifiedAdmin } from "../verified-staff";

const DAY = 24 * 60 * 60 * 1000;
/** Days of access kept after the paid period ends, while Paddle retries a failed renewal. */
const GRACE_DAYS = 3;
const LIVE = ["ACTIVE", "TRIALING", "PAST_DUE"];

/** Platform admins (with a verified second factor, m3b-spec 2.9) are exempt from the plan and membership checks. */
const isStaff = (actor: Actor) => isVerifiedAdmin(actor);

/**
 * Pro access (the seller dashboard itself is free): an active (or trialing / in-grace) subscription, which shows as
 * `plan = PRO` with `planUntil` in the future. Platform admins are exempt. 402 `subscription_required` otherwise.
 */
export async function sellerHasAccess(db: Db, actor: Actor, sellerId: string, now = systemClock.now()): Promise<boolean> {
  if (isStaff(actor)) return true;
  const s = await db.seller.findUnique({ where: { id: sellerId }, select: { plan: true, planUntil: true } });
  return !!s && effectivePlan(s, now) === "PRO";
}

/** Pro growth tools (AI reply drafts, bulk CSV requests, export, trends) need an active subscription. Admins exempt. 402 `pro_required`. */
export async function assertSellerPro(db: Db, actor: Actor, sellerId: string, now = systemClock.now()): Promise<void> {
  if (!(await sellerHasAccess(db, actor, sellerId, now))) {
    throw new HttpError(402, "pro_required", "This is a Pro feature. Open Billing to upgrade.");
  }
}

/** Basic seller tools (hub, replies, products, team, basic review requests, widgets) are free; kept for callers that still need the paid check. */
export async function assertSellerSubscribed(db: Db, actor: Actor, sellerId: string, now = systemClock.now()): Promise<void> {
  if (!(await sellerHasAccess(db, actor, sellerId, now))) {
    throw new HttpError(402, "subscription_required", "This business needs an active subscription. Open Billing to subscribe.");
  }
}

/** `GET /api/sellers/[id]/billing`: plan and subscription state for a member of the business (or an admin). */
export async function loadBillingStatus(db: Db, actor: Actor, sellerId: string, now = systemClock.now()) {
  const member = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { role: true } });
  if (!member && !isStaff(actor)) return null;
  const seller = await db.seller.findUnique({ where: { id: sellerId }, select: { id: true, name: true, plan: true, planUntil: true } });
  if (!seller) return null;
  const sub = await db.billingSubscription.findFirst({
    where: { sellerId, provider: "PADDLE", status: { not: "CHECKOUT_STARTED" } },
    orderBy: { updatedAt: "desc" },
    select: { status: true, planType: true, currentPeriodEnd: true, cancelAt: true, lastPaidAt: true },
  });
  return {
    seller: { id: seller.id, name: seller.name },
    active: effectivePlan(seller, now) === "PRO",
    accessUntil: seller.planUntil?.toISOString() ?? null,
    isOwner: member?.role === "OWNER",
    subscription: sub
      ? { status: sub.status, planType: sub.planType, currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null, cancelAt: sub.cancelAt?.toISOString() ?? null, lastPaidAt: sub.lastPaidAt?.toISOString() ?? null }
      : null,
  };
}

/**
 * Owner starts a Paddle checkout: save a CHECKOUT_STARTED row with our reference and return what the overlay needs. The
 * browser sends the reference back to Paddle as `customData`, which is how the webhook finds this business.
 */
export async function startCheckout(db: Db, actor: Actor, sellerId: string, cfg: PaddleConfig, planType: PlanType, now = systemClock.now()) {
  const member = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { role: true } });
  if (member?.role !== "OWNER") throw new HttpError(403, "forbidden", "Only the business owner can manage billing");
  const seller = await db.seller.findUnique({ where: { id: sellerId }, select: { status: true, plan: true, planUntil: true } });
  if (!seller || seller.status === "CLOSED" || seller.status === "SUSPENDED") throw new HttpError(409, "not_billable", "This business can't start a subscription right now");
  const live = await db.billingSubscription.findFirst({ where: { sellerId, provider: "PADDLE", status: { in: ["ACTIVE", "TRIALING"] }, cancelAt: null }, select: { id: true } });
  if (live && effectivePlan(seller, now) === "PRO") throw new HttpError(409, "already_subscribed", "This business already has an active subscription");
  const user = await db.user.findUnique({ where: { id: actor.id }, select: { email: true } });
  const reference = `rp_${randomBytes(12).toString("hex")}`;
  const priceId = cfg.prices[planType];
  await db.billingSubscription.create({ data: { sellerId, provider: "PADDLE", reference, planId: priceId, planType, createdById: actor.id } });
  return { environment: cfg.env, clientToken: cfg.clientToken, priceId, planType, reference, sellerId, email: user?.email ?? null };
}

/** Owner cancels: Paddle stops renewing at the end of the paid period; access stays until then. */
export async function cancelSubscription(db: Db, actor: Actor, sellerId: string, cfg: PaddleConfig, fetchImpl?: typeof fetch) {
  const member = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { role: true } });
  if (member?.role !== "OWNER") throw new HttpError(403, "forbidden", "Only the business owner can manage billing");
  const sub = await db.billingSubscription.findFirst({
    where: { sellerId, provider: "PADDLE", status: { in: LIVE }, providerSubscriptionId: { not: null } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, providerSubscriptionId: true },
  });
  if (!sub?.providerSubscriptionId) throw new HttpError(404, "no_subscription", "There is no active subscription to cancel");
  const cancelAt = await cancelPaddleSubscription(cfg, sub.providerSubscriptionId, fetchImpl)
    .catch(() => { throw new HttpError(502, "provider_unavailable", "Paddle could not be reached. Please try again in a few minutes."); });
  await db.billingSubscription.update({ where: { id: sub.id }, data: { cancelAt } });
  await db.auditLog.create({ data: { actorType: "USER", actorId: actor.id, action: "seller.subscription_cancel", entityType: "Seller", entityId: sellerId, metadata: { subscription: sub.id } } });
  return { cancelAt: cancelAt?.toISOString() ?? null };
}

type Outcome = "PROCESSED" | "IGNORED" | "UNMATCHED" | "DUPLICATE";

const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

const HANDLED = new Set([
  "subscription.created", "subscription.activated", "subscription.updated", "subscription.trialing", "subscription.past_due",
  "subscription.paused", "subscription.resumed", "subscription.canceled", "transaction.completed",
]);

const STATUS: Record<string, string> = { active: "ACTIVE", trialing: "TRIALING", past_due: "PAST_DUE", paused: "PAUSED", canceled: "CANCELED" };

/**
 * Applies one verified Paddle webhook, exactly once (BillingEvent is unique per provider event id; the event row and its effects
 * commit together). Active/trialing -> dashboard access until the period end + 3-day grace. Past due keeps the current end (Paddle
 * retries). Paused/canceled -> access ends now, unless the business has another live subscription.
 */
export async function handlePaddleEvent(db: Db, ev: PaddleEvent, payload: Prisma.InputJsonValue, cfg: Pick<PaddleConfig, "prices">, now = systemClock.now()): Promise<Outcome> {
  try {
    return await db.$transaction(async (t) => {
      const tx = t as unknown as Db;
      const sub = (ev.reference ? await tx.billingSubscription.findUnique({ where: { reference: ev.reference } }) : null)
        ?? (ev.subscriptionId ? await tx.billingSubscription.findUnique({ where: { providerSubscriptionId: ev.subscriptionId } }) : null);
      const outcome: Outcome = !HANDLED.has(ev.type) ? "IGNORED" : sub ? "PROCESSED" : "UNMATCHED";
      await tx.billingEvent.create({ data: { provider: "PADDLE", providerEventId: ev.id, type: ev.type, subscriptionId: sub?.id ?? null, outcome, payload } });
      if (outcome !== "PROCESSED" || !sub) return outcome;

      const ids = {
        ...(ev.subscriptionId ? { providerSubscriptionId: ev.subscriptionId } : {}),
        ...(ev.customerId ? { providerCustomerId: ev.customerId } : {}),
        ...(ev.priceId ? { planId: ev.priceId, planType: planTypeForPrice(cfg, ev.priceId) ?? sub.planType } : {}),
        ...(ev.periodEnd ? { currentPeriodEnd: ev.periodEnd } : {}),
      };
      const periodEnd = ev.periodEnd ?? sub.currentPeriodEnd;

      if (ev.type === "transaction.completed") {
        await tx.billingSubscription.update({ where: { id: sub.id }, data: { ...ids, lastPaidAt: ev.billedAt ?? now, ...(sub.status === "CHECKOUT_STARTED" ? { status: "ACTIVE" } : {}) } });
        if (periodEnd) await grantAccess(tx, sub.sellerId, periodEnd, sub.id);
        return outcome;
      }

      const status = STATUS[ev.status ?? ""] ?? (ev.type === "subscription.canceled" ? "CANCELED" : ev.type === "subscription.past_due" ? "PAST_DUE" : sub.status);
      await tx.billingSubscription.update({ where: { id: sub.id }, data: { ...ids, status, cancelAt: ev.cancelAt } });
      if ((status === "ACTIVE" || status === "TRIALING") && periodEnd) {
        await grantAccess(tx, sub.sellerId, periodEnd, sub.id);
      } else if (status === "PAUSED" || status === "CANCELED") {
        const other = await tx.billingSubscription.findFirst({ where: { sellerId: sub.sellerId, id: { not: sub.id }, status: { in: ["ACTIVE", "TRIALING"] } }, select: { id: true } });
        if (!other) {
          await tx.seller.update({ where: { id: sub.sellerId }, data: { planUntil: ev.canceledAt && ev.canceledAt < now ? ev.canceledAt : now } });
          await tx.auditLog.create({ data: { actorType: "SYSTEM", actorId: null, action: "seller.subscription_ended", entityType: "Seller", entityId: sub.sellerId, metadata: { provider: "PADDLE", subscription: sub.id, status } } });
        }
      }
      return outcome;
    });
  } catch (e) {
    if (isUnique(e)) return "DUPLICATE"; // the same event delivered again: already handled
    throw e;
  }
}

async function grantAccess(tx: Db, sellerId: string, periodEnd: Date, subscriptionId: string) {
  const planUntil = addMs(periodEnd, GRACE_DAYS * DAY);
  const seller = await tx.seller.findUnique({ where: { id: sellerId }, select: { plan: true, planUntil: true } });
  if (seller?.plan === "PRO" && (!seller.planUntil || seller.planUntil >= planUntil)) return; // already covered (out-of-order event)
  await tx.seller.update({ where: { id: sellerId }, data: { plan: "PRO", planUntil, planRequestedAt: null } });
  await tx.auditLog.create({ data: { actorType: "SYSTEM", actorId: null, action: "seller.plan_paid", entityType: "Seller", entityId: sellerId, metadata: { provider: "PADDLE", subscription: subscriptionId } } });
}
