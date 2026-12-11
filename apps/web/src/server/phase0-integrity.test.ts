import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import { HttpError } from "./http";
import { assertNotProductInsider } from "./review-integrity";
import { authorizeSellerProducts, initialProductStatus } from "./seller-products";
import { decidePendingProduct, productDecisionInput } from "./product-approvals";
import { detectUploadMime } from "./upload-checks";
import type { Actor } from "./session";
import type { Db } from "./db";

const memberDb = (member: { userId: string } | null) => ({ sellerMember: { findFirst: vi.fn(async () => member) } });

async function code(p: Promise<unknown>) {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof HttpError ? e.code : String(e);
  }
}

describe("assertNotProductInsider", () => {
  it("blocks members of the product's seller", async () => {
    expect(await code(assertNotProductInsider(memberDb({ userId: "u1" }), "u1", { sellerId: "s1" }))).toBe("seller_self_review");
  });
  it("blocks the user who listed the product, even without a seller", async () => {
    expect(await code(assertNotProductInsider(memberDb(null), "u1", { sellerId: null, createdById: "u1" }))).toBe("seller_self_review");
  });
  it("allows independent customers", async () => {
    expect(await code(assertNotProductInsider(memberDb(null), "u2", { sellerId: "s1", createdById: "u1" }))).toBe("ok");
  });
});

function sellerDb(opts: { status?: string; member?: string | null; suspension?: boolean; plan?: string }) {
  return {
    // Paying business by default (the Seller Hub needs an active subscription).
    seller: { findUnique: vi.fn(async () => (opts.status ? { id: "s1", name: "Shop", status: opts.status, plan: opts.plan ?? "PRO", planUntil: null } : null)) },
    sellerMember: { findUnique: vi.fn(async () => (opts.member ? { role: opts.member } : null)) },
    enforcementAction: { findFirst: vi.fn(async () => (opts.suspension ? { id: "e1" } : null)) },
  } as unknown as Db;
}
const user: Actor = { id: "u1", role: "user" };
const admin2fa: Actor = { id: "a1", role: "admin", twoFactor: { enrolled: true, verified: true } };

describe("authorizeSellerProducts", () => {
  it("unverified seller owner may list, but listings start PENDING", async () => {
    const access = await authorizeSellerProducts(sellerDb({ status: "UNVERIFIED", member: "OWNER" }), user, "s1");
    expect(initialProductStatus(access)).toBe("PENDING");
  });
  it("verified seller publishes immediately", async () => {
    const access = await authorizeSellerProducts(sellerDb({ status: "VERIFIED", member: "MANAGER" }), user, "s1");
    expect(initialProductStatus(access)).toBe("ACTIVE");
  });
  it("suspended or closed sellers are blocked", async () => {
    expect(await code(authorizeSellerProducts(sellerDb({ status: "SUSPENDED", member: "OWNER" }), user, "s1"))).toBe("SELLER_SUSPENDED");
    expect(await code(authorizeSellerProducts(sellerDb({ status: "VERIFIED", member: "OWNER", suspension: true }), user, "s1"))).toBe("SELLER_SUSPENDED");
    expect(await code(authorizeSellerProducts(sellerDb({ status: "CLOSED", member: "OWNER" }), user, "s1"))).toBe("SELLER_CLOSED");
  });
  it("the Free plan keeps the basic catalog tools (no subscription gate)", async () => {
    const access = await authorizeSellerProducts(sellerDb({ status: "VERIFIED", member: "OWNER", plan: "FREE" }), user, "s1");
    expect(access.asStaff).toBe(false);
  });
  it("responders and outsiders are forbidden", async () => {
    expect(await code(authorizeSellerProducts(sellerDb({ status: "VERIFIED", member: "RESPONDER" }), user, "s1"))).toBe("forbidden");
    expect(await code(authorizeSellerProducts(sellerDb({ status: "VERIFIED", member: null }), user, "s1"))).toBe("forbidden");
  });
  it("moderators get no staff bypass", async () => {
    expect(await code(authorizeSellerProducts(sellerDb({ status: "VERIFIED", member: null }), { id: "m1", role: "moderator", twoFactor: { enrolled: true, verified: true } }, "s1"))).toBe("forbidden");
  });
  it("admins need a verified second factor", async () => {
    expect(await code(authorizeSellerProducts(sellerDb({ status: "UNVERIFIED" }), { id: "a1", role: "admin" }, "s1"))).toBe("TWO_FACTOR_REQUIRED");
    const access = await authorizeSellerProducts(sellerDb({ status: "UNVERIFIED" }), admin2fa, "s1");
    expect(access.asStaff).toBe(true);
    expect(initialProductStatus(access)).toBe("ACTIVE");
  });
});

describe("product approvals", () => {
  it("rejection needs a reason", () => {
    expect(productDecisionInput.safeParse({ decision: "REJECT" }).success).toBe(false);
    expect(productDecisionInput.safeParse({ decision: "REJECT", reason: "Photos do not match" }).success).toBe(true);
    expect(productDecisionInput.safeParse({ decision: "APPROVE" }).success).toBe(true);
  });

  function approvalDb(opts: { member?: boolean; updated?: number }) {
    const auditLog = { create: vi.fn(async () => ({})) };
    const product = {
      findFirst: vi.fn(async () => ({ id: "p1", sellerId: "s1" })),
      updateMany: vi.fn(async () => ({ count: opts.updated ?? 1 })),
    };
    const mediaAsset = { updateMany: vi.fn(async () => ({ count: 0 })) };
    const db = {
      product,
      auditLog,
      mediaAsset,
      sellerMember: { findFirst: vi.fn(async () => (opts.member ? { userId: "a1" } : null)) },
      $transaction: async (fn: (tx: unknown) => unknown) => fn({ product, auditLog, mediaAsset }),
    };
    return { db: db as unknown as Db, auditLog, product, mediaAsset };
  }

  it("approves a pending listing and audits it", async () => {
    const { db, auditLog, product } = approvalDb({});
    expect(await decidePendingProduct(db, admin2fa, "p1", { decision: "APPROVE" })).toEqual({ id: "p1", status: "ACTIVE" });
    expect(product.updateMany).toHaveBeenCalledWith({ where: { id: "p1", status: "PENDING" }, data: { status: "ACTIVE" } });
    expect(auditLog.create).toHaveBeenCalledOnce();
  });
  it("approval records human clearance on the listing's photos; rejection does not", async () => {
    const a = approvalDb({});
    await decidePendingProduct(a.db, admin2fa, "p1", { decision: "APPROVE" });
    expect(a.mediaAsset.updateMany).toHaveBeenCalledOnce();
    const r = approvalDb({});
    await decidePendingProduct(r.db, admin2fa, "p1", { decision: "REJECT", reason: "Photos do not match" });
    expect(r.mediaAsset.updateMany).not.toHaveBeenCalled();
  });
  it("an admin who belongs to the business cannot decide it", async () => {
    expect(await code(decidePendingProduct(approvalDb({ member: true }).db, admin2fa, "p1", { decision: "APPROVE" }))).toBe("CONFLICT_OF_INTEREST");
  });
  it("a listing decided concurrently is a conflict", async () => {
    expect(await code(decidePendingProduct(approvalDb({ updated: 0 }).db, admin2fa, "p1", { decision: "REJECT", reason: "duplicate" }))).toBe("invalid_transition");
  });
});

describe("detectUploadMime", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const mp4 = new Uint8Array([0, 0, 0, 0x18, ...[..."ftypisom"].map((c) => c.charCodeAt(0))]);
  const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
  it("trusts bytes, not the declared type", () => {
    expect(detectUploadMime(png, "IMAGE")).toBe("image/png");
    expect(detectUploadMime(mp4, "VIDEO")).toBe("video/mp4");
    expect(() => detectUploadMime(html, "IMAGE")).toThrow(HttpError);
    expect(() => detectUploadMime(png, "VIDEO")).toThrow(HttpError);
  });
});
