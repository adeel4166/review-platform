import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import { HttpError } from "../http";
import type { Db } from "../db";
import { parsePaddleEvent, paddleConfig, verifyPaddleSignature, type PaddleConfig } from "./paddle";
import { assertSellerSubscribed, cancelSubscription, handlePaddleEvent, startCheckout } from "./service";

const cfg: PaddleConfig = { env: "sandbox", apiKey: "pdl_key", webhookSecret: "pdl_ntfset_x", clientToken: "test_tok", prices: { MONTHLY: "pri_month", YEARLY: "pri_year" } };
const now = new Date("2026-12-01T00:00:00Z");
const user = { id: "u", role: "user" as const };
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof HttpError ? e.code : String(e)));

function fakeDb(o: { role?: string; seller?: { plan: string; planUntil: Date | null }; sub?: Record<string, unknown> | null; duplicate?: boolean } = {}) {
  const sub = o.sub === undefined ? { id: "bs1", sellerId: "s1", reference: "rp_1", providerSubscriptionId: null, status: "CHECKOUT_STARTED", planType: "MONTHLY", currentPeriodEnd: null } : o.sub;
  const db = {
    sellerMember: { findUnique: vi.fn(async () => (o.role ? { role: o.role } : null)) },
    seller: { findUnique: vi.fn(async () => ({ id: "s1", name: "Acme", status: "VERIFIED", ...(o.seller ?? { plan: "FREE", planUntil: null }) })), update: vi.fn<(a: unknown) => Promise<object>>(async () => ({})) },
    user: { findUnique: vi.fn(async () => ({ email: "owner@acme.test" })) },
    billingSubscription: {
      findFirst: vi.fn<(a: unknown) => Promise<unknown>>(async () => null),
      findUnique: vi.fn(async (a: { where: { reference?: string; providerSubscriptionId?: string } }) => (sub && (a.where.reference === sub.reference || a.where.providerSubscriptionId === "sub_9") ? sub : null)),
      create: vi.fn<(a: unknown) => Promise<object>>(async () => ({})),
      update: vi.fn<(a: unknown) => Promise<object>>(async () => ({})),
    },
    billingEvent: { create: vi.fn(async () => { if (o.duplicate) throw Object.assign(new Error("dup"), { code: "P2002" }); return {}; }) },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return db;
}

const event = (type: string, data: Record<string, unknown>) => ({ event_id: `evt_${type}`, event_type: type, occurred_at: "2026-12-01T00:00:00Z", data });
const subData = (status: string, extra: Record<string, unknown> = {}) => ({
  id: "sub_9", status, customer_id: "ctm_1", custom_data: { reference: "rp_1", sellerId: "s1", planType: "MONTHLY" },
  items: [{ price: { id: "pri_month" } }], current_billing_period: { starts_at: "2026-12-01T00:00:00Z", ends_at: "2027-01-01T00:00:00Z" }, ...extra,
});

describe("paddle adapter", () => {
  it("config needs keys, client token and both price ids; NEXT_PUBLIC_ names work too", () => {
    expect(paddleConfig({ PADDLE_API_KEY: "k", PADDLE_WEBHOOK_SECRET: "w" })).toBeNull();
    const c = paddleConfig({ PADDLE_API_KEY: "k", PADDLE_WEBHOOK_SECRET: "w", NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: "t", NEXT_PUBLIC_PADDLE_MONTHLY_PRICE_ID: "pri_a", PADDLE_YEARLY_PRICE_ID: "pri_b", PADDLE_ENV: "production" });
    expect(c).toMatchObject({ env: "production", clientToken: "t", prices: { MONTHLY: "pri_a", YEARLY: "pri_b" } });
  });
  it("signature: ts:body HMAC within tolerance passes; forged, stale or missing fails", () => {
    const body = '{"event_id":"evt_1"}';
    const ts = 1_800_000_000;
    const h1 = createHmac("sha256", "sec").update(`${ts}:${body}`).digest("hex");
    expect(verifyPaddleSignature(body, `ts=${ts};h1=${h1}`, "sec", ts + 5)).toBe(true);
    expect(verifyPaddleSignature(body + " ", `ts=${ts};h1=${h1}`, "sec", ts)).toBe(false);
    expect(verifyPaddleSignature(body, `ts=${ts};h1=${h1}`, "sec", ts + 301)).toBe(false);
    expect(verifyPaddleSignature(body, null, "sec", ts)).toBe(false);
  });
  it("parses subscription and transaction events", () => {
    expect(parsePaddleEvent(event("subscription.activated", subData("active")))).toMatchObject({ reference: "rp_1", subscriptionId: "sub_9", customerId: "ctm_1", priceId: "pri_month", status: "active", periodEnd: new Date("2027-01-01T00:00:00Z") });
    expect(parsePaddleEvent(event("transaction.completed", { id: "txn_1", subscription_id: "sub_9", billed_at: "2026-12-01T00:00:00Z", billing_period: { ends_at: "2027-01-01T00:00:00Z" } })))
      .toMatchObject({ subscriptionId: "sub_9", status: null, billedAt: new Date("2026-12-01T00:00:00Z") });
    expect(parsePaddleEvent({ event_type: "x" })).toBeNull();
  });
});

describe("paddle billing service", () => {
  it("checkout: owner only; saves a reference row and returns overlay data", async () => {
    expect(await code(startCheckout(fakeDb({ role: "MANAGER" }) as unknown as Db, user, "s1", cfg, "YEARLY", now))).toBe("forbidden");
    const db = fakeDb({ role: "OWNER" });
    const r = await startCheckout(db as unknown as Db, user, "s1", cfg, "YEARLY", now);
    expect(r).toMatchObject({ environment: "sandbox", clientToken: "test_tok", priceId: "pri_year", planType: "YEARLY", sellerId: "s1", email: "owner@acme.test" });
    expect(db.billingSubscription.create.mock.calls[0]?.[0]).toMatchObject({ data: { provider: "PADDLE", reference: r.reference, planId: "pri_year", planType: "YEARLY" } });
  });
  it("activated -> access until period end + 3 days; ids saved", async () => {
    const db = fakeDb();
    const ev = parsePaddleEvent(event("subscription.activated", subData("active")));
    expect(ev && (await handlePaddleEvent(db as unknown as Db, ev, {}, cfg, now))).toBe("PROCESSED");
    expect(db.seller.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { plan: "PRO", planUntil: new Date("2027-01-04T00:00:00Z"), planRequestedAt: null } });
    expect(db.billingSubscription.update.mock.calls[0]?.[0]).toMatchObject({ data: { status: "ACTIVE", providerSubscriptionId: "sub_9", providerCustomerId: "ctm_1", planType: "MONTHLY", currentPeriodEnd: new Date("2027-01-01T00:00:00Z") } });
  });
  it("past due keeps access; canceled ends it now", async () => {
    const pd = fakeDb();
    const evPd = parsePaddleEvent(event("subscription.past_due", subData("past_due")));
    await handlePaddleEvent(pd as unknown as Db, evPd!, {}, cfg, now);
    expect(pd.seller.update).not.toHaveBeenCalled();
    const c = fakeDb();
    const evC = parsePaddleEvent(event("subscription.canceled", subData("canceled", { canceled_at: "2026-11-30T00:00:00Z" })));
    await handlePaddleEvent(c as unknown as Db, evC!, {}, cfg, now);
    expect(c.seller.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { planUntil: new Date("2026-11-30T00:00:00Z") } });
  });
  it("scheduled cancel is stored; unknown events IGNORED; unmatched kept; redeliveries DUPLICATE", async () => {
    const db = fakeDb();
    const ev = parsePaddleEvent(event("subscription.updated", subData("active", { scheduled_change: { action: "cancel", effective_at: "2027-01-01T00:00:00Z" } })));
    await handlePaddleEvent(db as unknown as Db, ev!, {}, cfg, now);
    expect(db.billingSubscription.update.mock.calls[0]?.[0]).toMatchObject({ data: { cancelAt: new Date("2027-01-01T00:00:00Z") } });
    expect(await handlePaddleEvent(fakeDb() as unknown as Db, parsePaddleEvent(event("customer.updated", {}))!, {}, cfg, now)).toBe("IGNORED");
    expect(await handlePaddleEvent(fakeDb({ sub: null }) as unknown as Db, ev!, {}, cfg, now)).toBe("UNMATCHED");
    expect(await handlePaddleEvent(fakeDb({ duplicate: true }) as unknown as Db, ev!, {}, cfg, now)).toBe("DUPLICATE");
  });
  it("cancel calls Paddle at the end of the period and stores the date", async () => {
    const db = fakeDb({ role: "OWNER" });
    db.billingSubscription.findFirst.mockResolvedValueOnce({ id: "bs1", providerSubscriptionId: "sub_9" });
    const fetchImpl = vi.fn<(u: unknown, i: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ data: { scheduled_change: { action: "cancel", effective_at: "2027-01-01T00:00:00Z" } } }), { status: 200 }));
    const r = await cancelSubscription(db as unknown as Db, user, "s1", cfg, fetchImpl as unknown as typeof fetch);
    expect(r.cancelAt).toBe("2027-01-01T00:00:00.000Z");
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe("https://sandbox-api.paddle.com/subscriptions/sub_9/cancel");
    expect(JSON.parse(String(fetchImpl.mock.calls[0]?.[1].body))).toEqual({ effective_from: "next_billing_period" });
  });
  it("dashboard access: 402 without an active subscription; admins with a verified second factor exempt", async () => {
    expect(await code(assertSellerSubscribed(fakeDb() as unknown as Db, user, "s1", now))).toBe("subscription_required");
    expect(await code(assertSellerSubscribed(fakeDb({ seller: { plan: "PRO", planUntil: new Date("2027-01-01") } }) as unknown as Db, user, "s1", now))).toBe("ok");
    expect(await code(assertSellerSubscribed(fakeDb() as unknown as Db, { id: "a", role: "admin", twoFactor: { enrolled: true, verified: true } }, "s1", now))).toBe("ok");
    // m3b-spec 2.9 (security audit Dec 2026): no staff bypass without 2FA.
    expect(await code(assertSellerSubscribed(fakeDb() as unknown as Db, { id: "a", role: "admin" }, "s1", now))).toBe("subscription_required");
  });
});
