import { randomBytes } from "node:crypto";
import { addMs, systemClock } from "@rp/core";
import type { Prisma } from "@rp/db";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { effectivePlan } from "../business-plans";
import { checkoutUrl, createCheckoutToken, type SafepayConfig, type SafepayEvent } from "./safepay";

const DAY = 24 * 60 * 60 * 1000;
const GRACE_DAYS = 3;

/** Owner starts a Pro checkout: get a Safepay token, save a CHECKOUT_STARTED row with our reference, return the hosted Safepay URL. */
export async function startCheckout(db: Db, actor: Actor, sellerId: string, cfg: SafepayConfig, origin: string, deps: { fetchImpl?: typeof fetch; now?: Date } = {}) {
  const now = deps.now ?? systemClock.now();
  const member = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { role: true } });
  if (member?.role !== "OWNER") throw new HttpError(403, "forbidden", "Only the business owner can manage billing");
  const seller = await db.seller.findUnique({ where: { id: sellerId }, select: { status: true, plan: true, planUntil: true } });
  if (!seller || seller.status === "CLOSED" || seller.status === "SUSPENDED") throw new HttpError(409, "not_billable", "This business can't start a subscription right now");
  const live = await db.billingSubscription.findFirst({ where: { sellerId, status: { in: ["ACTIVE", "PAST_DUE"] } }, select: { id: true } });
  if (live && effectivePlan(seller, now) === "PRO") throw new HttpError(409, "already_subscribed", "This business already has an active Pro subscription");

  // Token first: a failed provider call must not leave an orphan checkout row behind.
  const token = await createCheckoutToken(cfg, deps.fetchImpl).catch(() => { throw new HttpError(502, "provider_unavailable", "The payment page could not be opened right now. Please try again in a few minutes."); });
  const reference = `rp_${randomBytes(12).toString("hex")}`;
  await db.billingSubscription.create({ data: { sellerId, provider: "SAFEPAY", reference, planId: cfg.planId, createdById: actor.id } });
  const back = `${origin}/seller/${encodeURIComponent(sellerId)}/analytics`;
  return { url: checkoutUrl(cfg, { token, reference, redirectUrl: `${back}?billing=return`, cancelUrl: `${back}?billing=cancelled` }) };
}

type Outcome = "PROCESSED" | "IGNORED" | "UNMATCHED" | "DUPLICATE";

const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

/**
 * Applies one verified Safepay webhook, exactly once (BillingEvent is unique per provider event id; the event row and its effects
 * commit together). Payment succeeded -> Pro until max(now, current end) + one period + 3-day grace. Failed/unpaid -> PAST_DUE,
 * cancelled/ended -> CANCELED/ENDED: Pro then simply runs out at the end of the paid period (no early removal).
 */
export async function handleSafepayEvent(db: Db, ev: SafepayEvent, payload: Prisma.InputJsonValue, cfg: Pick<SafepayConfig, "periodDays">, now = systemClock.now()): Promise<Outcome> {
  try {
    return await db.$transaction(async (t) => {
      const tx = t as unknown as Db;
      const sub = (ev.reference ? await tx.billingSubscription.findUnique({ where: { reference: ev.reference } }) : null)
        ?? (ev.subscriptionId ? await tx.billingSubscription.findUnique({ where: { providerSubscriptionId: ev.subscriptionId } }) : null);
      const known = /^subscription\.(created|payment\.succeeded|payment\.failed|unpaid|canceled|cancelled|ended)$/.test(ev.type);
      const outcome: Outcome = !known ? "IGNORED" : sub ? "PROCESSED" : "UNMATCHED";
      await tx.billingEvent.create({ data: { provider: "SAFEPAY", providerEventId: ev.id, type: ev.type, subscriptionId: sub?.id ?? null, outcome, payload } });
      if (outcome !== "PROCESSED" || !sub) return outcome;

      const link = ev.subscriptionId && !sub.providerSubscriptionId ? { providerSubscriptionId: ev.subscriptionId } : {};
      if (ev.type === "subscription.payment.succeeded") {
        const seller = await tx.seller.findUnique({ where: { id: sub.sellerId }, select: { plan: true, planUntil: true } });
        const base = seller?.plan === "PRO" && seller.planUntil && seller.planUntil > now ? seller.planUntil : now;
        const planUntil = addMs(base, (cfg.periodDays + GRACE_DAYS) * DAY);
        await tx.billingSubscription.update({ where: { id: sub.id }, data: { ...link, status: "ACTIVE", lastPaidAt: now } });
        await tx.seller.update({ where: { id: sub.sellerId }, data: { plan: "PRO", planUntil, planRequestedAt: null } });
        await tx.auditLog.create({ data: { actorType: "SYSTEM", actorId: null, action: "seller.plan_paid", entityType: "Seller", entityId: sub.sellerId, metadata: { provider: "SAFEPAY", subscription: sub.id } } });
      } else {
        const status = ev.type === "subscription.created" ? sub.status
          : ev.type === "subscription.payment.failed" || ev.type === "subscription.unpaid" ? "PAST_DUE"
          : ev.type === "subscription.ended" ? "ENDED" : "CANCELED";
        await tx.billingSubscription.update({ where: { id: sub.id }, data: { ...link, status } });
      }
      return outcome;
    });
  } catch (e) {
    if (isUnique(e)) return "DUPLICATE"; // the same event delivered again: already handled
    throw e;
  }
}
