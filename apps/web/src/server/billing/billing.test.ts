import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import { HttpError } from "../http";
import type { Db } from "../db";
import { checkoutUrl, parseSafepayEvent, safepayConfig, verifySafepaySignature, type SafepayConfig } from "./safepay";
import { handleSafepayEvent, startCheckout } from "./service";

const cfg: SafepayConfig = { env: "sandbox", apiHost: "https://sandbox.api.getsafepay.com", checkoutHost: "https://sandbox.api.getsafepay.com", secretKey: "sk", webhookSecret: "whsec", planId: "plan_123", periodDays: 31 };
const now = new Date("2026-12-01T00:00:00Z");
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof HttpError ? e.code : String(e)));

describe("safepay adapter", () => {
  it("is off unless key, webhook secret and plan are all set", () => {
    expect(safepayConfig({ SAFEPAY_SECRET_KEY: "a", SAFEPAY_WEBHOOK_SECRET: "b" })).toBeNull();
    const c = safepayConfig({ SAFEPAY_SECRET_KEY: "a", SAFEPAY_WEBHOOK_SECRET: "b", SAFEPAY_PRO_PLAN_ID: "plan_x", SAFEPAY_ENV: "production" });
    expect(c?.apiHost).toBe("https://api.getsafepay.com");
    expect(c?.checkoutHost).toBe("https://getsafepay.com");
    expect(safepayConfig({ SAFEPAY_SECRET_KEY: "a", SAFEPAY_WEBHOOK_SECRET: "b", SAFEPAY_PRO_PLAN_ID: "plan_x" })?.env).toBe("sandbox");
  });
  it("builds the hosted checkout URL with plan, token, env and return URLs", () => {
    const u = new URL(checkoutUrl(cfg, { token: "tok", reference: "rp_1", redirectUrl: "https://app.example/ok", cancelUrl: "https://app.example/no" }));
    expect(u.origin + u.pathname).toBe("https://sandbox.api.getsafepay.com/checkout/auth/login");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ plan_id: "plan_123", auth_token: "tok", env: "sandbox", redirect_url: "https://app.example/ok", cancel_url: "https://app.example/no", reference: "rp_1" });
  });
  it("accepts only the exact HMAC-SHA512 of the raw body", () => {
    const body = JSON.stringify({ id: "evt_1", type: "subscription.payment.succeeded" });
    const sig = createHmac("sha512", "whsec").update(body).digest("hex");
    expect(verifySafepaySignature(body, sig, "whsec")).toBe(true);
    expect(verifySafepaySignature(body, sig.toUpperCase(), "whsec")).toBe(true);
    expect(verifySafepaySignature(`${body} `, sig, "whsec")).toBe(false);
    expect(verifySafepaySignature(body, sig, "other")).toBe(false);
    expect(verifySafepaySignature(body, null, "whsec")).toBe(false);
    expect(verifySafepaySignature(body, "zz", "whsec")).toBe(false);
  });
  it("reads id, type, reference and subscription id (sub_id fallback)", () => {
    expect(parseSafepayEvent({ id: "e", type: "t", data: { reference: "r", sub_id: "sub_9", plan_id: "p" } })).toEqual({ id: "e", type: "t", reference: "r", subscriptionId: "sub_9", planId: "p" });
    expect(parseSafepayEvent({ type: "t" })).toBeNull();
  });
});

function fakeDb(o: { role?: string; sub?: Record<string, unknown> | null; seller?: { plan: string; planUntil: Date | null }; duplicate?: boolean; live?: boolean } = {}) {
  const sub = o.sub === undefined ? { id: "bs1", sellerId: "s1", reference: "rp_1", providerSubscriptionId: null, status: "CHECKOUT_STARTED" } : o.sub;
  const db = {
    sellerMember: { findUnique: vi.fn(async () => (o.role ? { role: o.role } : null)) },
    seller: { findUnique: vi.fn(async () => ({ status: "VERIFIED", ...(o.seller ?? { plan: "FREE", planUntil: null }) })), update: vi.fn(async () => ({})) },
    billingSubscription: {
      findFirst: vi.fn(async () => (o.live ? { id: "x" } : null)),
      findUnique: vi.fn(async (a: { where: { reference?: string; providerSubscriptionId?: string } }) => (sub && (a.where.reference === sub.reference || a.where.providerSubscriptionId === "sub_9") ? sub : null)),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    },
    billingEvent: { create: vi.fn(async () => { if (o.duplicate) throw Object.assign(new Error("dup"), { code: "P2002" }); return {}; }) },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return db;
}
const ev = (type: string, extra: Partial<{ reference: string | null; subscriptionId: string | null }> = {}) => ({ id: `evt_${type}`, type, reference: "rp_1", subscriptionId: "sub_9", planId: "plan_123", ...extra });

describe("billing service", () => {
  it("only the owner can start checkout; the reference is saved before redirecting", async () => {
    expect(await code(startCheckout(fakeDb({ role: "MANAGER" }) as unknown as Db, { id: "u", role: "user" }, "s1", cfg, "https://app.example", { now }))).toBe("forbidden");
    const db = fakeDb({ role: "OWNER" });
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: "tok" }), { status: 200 })) as unknown as typeof fetch;
    const r = await startCheckout(db as unknown as Db, { id: "u", role: "user" }, "s1", cfg, "https://app.example", { now, fetchImpl });
    expect(db.billingSubscription.create).toHaveBeenCalledOnce();
    expect(new URL(r.url).searchParams.get("redirect_url")).toBe("https://app.example/seller/s1/analytics?billing=return");
  });
  it("a provider failure leaves no checkout row behind", async () => {
    const db = fakeDb({ role: "OWNER" });
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
    expect(await code(startCheckout(db as unknown as Db, { id: "u", role: "user" }, "s1", cfg, "https://app.example", { now, fetchImpl }))).toBe("provider_unavailable");
    expect(db.billingSubscription.create).not.toHaveBeenCalled();
  });
  it("payment succeeded -> Pro for one period + 3-day grace, extended from the current end when renewing early", async () => {
    const db = fakeDb();
    expect(await handleSafepayEvent(db as unknown as Db, ev("subscription.payment.succeeded"), {}, cfg, now)).toBe("PROCESSED");
    expect(db.seller.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { plan: "PRO", planUntil: new Date("2027-01-04T00:00:00Z"), planRequestedAt: null } });
    expect(db.billingSubscription.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "ACTIVE", providerSubscriptionId: "sub_9" }) }));
    const renew = fakeDb({ seller: { plan: "PRO", planUntil: new Date("2026-12-20T00:00:00Z") } });
    await handleSafepayEvent(renew as unknown as Db, ev("subscription.payment.succeeded"), {}, cfg, now);
    expect(renew.seller.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ planUntil: new Date("2027-01-23T00:00:00Z") }) }));
  });
  it("failed / cancelled payments never remove Pro early; they only mark the subscription", async () => {
    for (const [type, status] of [["subscription.payment.failed", "PAST_DUE"], ["subscription.canceled", "CANCELED"], ["subscription.ended", "ENDED"]] as const) {
      const db = fakeDb();
      await handleSafepayEvent(db as unknown as Db, ev(type), {}, cfg, now);
      expect(db.billingSubscription.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status }) }));
      expect(db.seller.update).not.toHaveBeenCalled();
    }
  });
  it("matches by subscription id when Safepay does not echo our reference", async () => {
    const db = fakeDb();
    expect(await handleSafepayEvent(db as unknown as Db, ev("subscription.payment.succeeded", { reference: null }), {}, cfg, now)).toBe("PROCESSED");
  });
  it("unknown subscriptions are kept UNMATCHED for an admin; unknown event types are IGNORED; redeliveries are DUPLICATE", async () => {
    expect(await handleSafepayEvent(fakeDb({ sub: null }) as unknown as Db, ev("subscription.payment.succeeded"), {}, cfg, now)).toBe("UNMATCHED");
    expect(await handleSafepayEvent(fakeDb() as unknown as Db, ev("payment.succeeded"), {}, cfg, now)).toBe("IGNORED");
    const dup = fakeDb({ duplicate: true });
    expect(await handleSafepayEvent(dup as unknown as Db, ev("subscription.payment.succeeded"), {}, cfg, now)).toBe("DUPLICATE");
    expect(dup.seller.update).not.toHaveBeenCalled();
  });
});
