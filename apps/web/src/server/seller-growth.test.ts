import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: async () => null }));
vi.mock("@/server/db", () => ({ db: {} }));

import { HttpError } from "./http";
import { createReviewRequests, maskEmail, productReviewQr, parseRecipients, requireSellerMember, reviewRequestInput, whatsappUrl } from "./seller-requests";
import { computeResponseStats, createSellerDispute, fillTemplate, parseReplyDraft, sellerProfileInput, DISPUTE_LIMIT_30D } from "./seller-inbox";
import { sellerJsonLd } from "./seller-widget";
import { verifyInviteToken } from "./review-invites";
import type { Db } from "./db";

beforeAll(() => { process.env.AUTH_SECRET = "test-secret-for-invites"; });

const NOW = new Date("2026-12-11T10:00:00Z");
const owner = { id: "u1", role: "user" } as never;

/** Fake db with just what the request flow touches. */
function fakeDb(opts: { plan?: "FREE" | "PRO"; used?: number; recent?: string[]; member?: string | null } = {}) {
  const created: Record<string, unknown>[] = [];
  const outbox: Record<string, unknown>[] = [];
  const db = {
    seller: {
      findUnique: vi.fn(async () => ({ id: "s1", name: "Shop", status: "VERIFIED", plan: opts.plan ?? "FREE", planUntil: opts.plan === "PRO" ? new Date("2027-12-01") : null })),
    },
    sellerMember: { findUnique: vi.fn(async () => (opts.member === null ? null : { role: opts.member ?? "OWNER" })) },
    enforcementAction: { findFirst: vi.fn(async () => null) },
    product: { findFirst: vi.fn(async () => ({ id: "p1", slug: "phone", name: "Phone" })) },
    reviewRequest: {
      count: vi.fn(async () => opts.used ?? 0),
      findMany: vi.fn(async () => (opts.recent ?? []).map((email) => ({ email }))),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => { created.push(a.data); return { id: `r${created.length}` }; }),
    },
    outboxEvent: { create: vi.fn(async (a: { data: Record<string, unknown> }) => { outbox.push(a.data); return {}; }) },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return { db: db as unknown as Db, created, outbox };
}

describe("review requests", () => {
  it("parses pasted lists and CSV (header, duplicates, names, bad rows)", () => {
    const r = parseRecipients("email,name\nali@example.com, Ali\nALI@example.com\nnot-an-email\n\nsara@example.com;Sara Khan");
    expect(r.recipients).toEqual([{ email: "ali@example.com", name: "Ali" }, { email: "sara@example.com", name: "Sara Khan" }]);
    expect(r.invalid).toBe(1);
  });

  it("creates one signed invite per email, queues the mail and skips recently asked customers", async () => {
    const { db, created, outbox } = fakeDb({ recent: ["old@example.com"] });
    const input = reviewRequestInput.parse({ channel: "EMAIL", productId: "p1", recipients: [{ email: "a@example.com", name: "A" }, { email: "old@example.com" }] });
    const out = await createReviewRequests(db, owner, "s1", input, "https://rp.test", NOW);
    expect(out).toMatchObject({ created: 1, skipped: 1 });
    expect(created[0]).toMatchObject({ channel: "EMAIL", email: "a@example.com", customerName: "A" });
    expect(outbox[0]).toMatchObject({ type: "seller.review_request_created", payload: { requestId: "r1" } });
    const token = decodeURIComponent(String(created[0]!.inviteUrl).split("invite=")[1]!);
    expect(verifyInviteToken(token, "p1", NOW)).toBe(created[0]!.inviteNonce);
  });

  it("enforces the monthly plan allowance", async () => {
    const { db } = fakeDb({ used: 50 });
    const input = reviewRequestInput.parse({ channel: "EMAIL", productId: "p1", recipients: [{ email: "a@example.com" }] });
    await expect(createReviewRequests(db, owner, "s1", input, "https://rp.test", NOW)).rejects.toMatchObject({ status: 429, code: "request_limit" });
    const pro = fakeDb({ used: 50, plan: "PRO" });
    await expect(createReviewRequests(pro.db, owner, "s1", input, "https://rp.test", NOW)).resolves.toMatchObject({ created: 1 });
  });

  it("makes WhatsApp links and needs an owner or manager", async () => {
    const { db } = fakeDb();
    const out = await createReviewRequests(db, owner, "s1", reviewRequestInput.parse({ channel: "LINK", productId: "p1", count: 2 }), "https://rp.test", NOW);
    expect(out.links).toHaveLength(2);
    expect(out.links[0]!.whatsapp).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const responder = fakeDb({ member: "RESPONDER" });
    await expect(createReviewRequests(responder.db, owner, "s1", reviewRequestInput.parse({ channel: "LINK", productId: "p1" }), "https://rp.test", NOW)).rejects.toBeInstanceOf(HttpError);
  });

  it("hides the business from non-members and masks emails", async () => {
    const { db } = fakeDb({ member: null });
    await expect(requireSellerMember(db, owner, "s1")).rejects.toMatchObject({ status: 404 });
    expect(maskEmail("ahmed@example.com")).toBe("ah***@example.com");
    expect(whatsappUrl("https://x", "P", "S")).toContain(encodeURIComponent("https://x"));
  });
});

describe("inbox helpers", () => {
  it("fills templates", () => {
    expect(fillTemplate("Thanks {name} for reviewing {product}!", { name: "Ali", product: "Phone" })).toBe("Thanks Ali for reviewing Phone!");
  });

  it("accepts a clean AI draft and strips links, emails and phone numbers", () => {
    expect(parseReplyDraft('```json\n{"reply":"Sorry! Mail us at help@shop.pk or call +92 300 1234567, see https://shop.pk"}\n```')).toBe("Sorry! Mail us at or call , see");
    expect(parseReplyDraft("not json")).toBeNull();
    expect(parseReplyDraft('{"text":"x"}')).toBeNull();
  });

  it("computes reply rate, median time and the fast-responder badge", () => {
    const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000);
    const rows = [0, 1, 2, 3, 4].map((i) => ({ publishedAt: NOW, replyAt: i < 4 ? at(i * 10) : null }));
    expect(computeResponseStats(rows)).toEqual({ reviews90: 5, replied: 4, rate: 80, medianHours: 15, fastResponder: true });
    expect(computeResponseStats([]).fastResponder).toBe(false);
  });

  it("validates the business profile (empty string clears, bad phone rejected)", () => {
    expect(sellerProfileInput.parse({ contactEmail: "", whatsapp: "+92 300 1234567" })).toEqual({ contactEmail: null, whatsapp: "+92 300 1234567" });
    expect(() => sellerProfileInput.parse({ contactPhone: "call me" })).toThrow();
    expect(() => sellerProfileInput.parse({ websiteUrl: "javascript:alert(1)" })).toThrow();
  });

  it("caps disputes per business", async () => {
    const { db } = fakeDb();
    Object.assign(db as object, {
      review: { findFirst: vi.fn(async () => ({ id: "rv1" })) },
      sellerMember: { findUnique: vi.fn(async () => ({ role: "OWNER" })), findMany: vi.fn(async () => [{ userId: "u1" }]) },
      report: { count: vi.fn(async () => DISPUTE_LIMIT_30D) },
    });
    await expect(createSellerDispute(db, owner, "s1", "rv1", { reason: "SPAM", details: "This is a competitor" }, NOW)).rejects.toMatchObject({ status: 429, code: "dispute_limit" });
  });

  it("builds Organization JSON-LD only with ratings", () => {
    expect(sellerJsonLd({ seller: { name: "Shop" }, rating: 4.5, ratingCount: 12 }, "https://rp.test/sellers/shop")).toMatchObject({ "@type": "Organization", aggregateRating: { ratingValue: 4.5, reviewCount: 12 } });
    expect(sellerJsonLd({ seller: { name: "Shop" }, rating: null, ratingCount: 0 }, "u")).not.toHaveProperty("aggregateRating");
  });
});

describe("review QR code", () => {
  it("encodes the product review page (no invite token) for members only", async () => {
    const { db } = fakeDb();
    Object.assign((db as unknown as { product: object }).product, { findFirst: vi.fn(async () => ({ slug: "phone" })) });
    const qr = await productReviewQr(db, owner, "s1", "p1", "https://rp.test");
    expect(qr.url).toBe("https://rp.test/products/phone/review");
    expect(qr.svg).toMatch(/^<svg[^>]+viewBox/);
    expect(qr.svg).not.toContain("<script");
    const outsider = fakeDb({ member: null });
    await expect(productReviewQr(outsider.db, owner, "s1", "p1", "https://rp.test")).rejects.toMatchObject({ status: 404 });
  });
});
