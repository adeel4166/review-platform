import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import { HttpError } from "./http";
import { applyAdminPlanAction, effectivePlan, requestUpgrade } from "./business-plans";
import type { Db } from "./db";
import type { Actor } from "./session";

const now = new Date("2026-12-01T00:00:00Z");
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof HttpError ? e.code : String(e)));
const admin: Actor = { id: "a1", role: "admin", twoFactor: { enrolled: true, verified: true } };

function fake(o: { role?: string | null; plan?: string; until?: Date | null; productStatus?: string; sellerStatus?: string } = {}) {
  const calls: unknown[] = [];
  const db = {
    sellerMember: { findUnique: vi.fn(async () => (o.role ? { role: o.role } : null)) },
    seller: { findUnique: vi.fn(async () => ({ id: "s1", plan: o.plan ?? "FREE", planUntil: o.until ?? null, status: "VERIFIED" })), update: vi.fn(async (a: unknown) => { calls.push(a); return {}; }) },
    product: { findUnique: vi.fn(async () => ({ id: "p1", status: o.productStatus ?? "ACTIVE", seller: { status: o.sellerStatus ?? "VERIFIED" } })), update: vi.fn(async (a: unknown) => { calls.push(a); return {}; }) },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db: db as unknown as Db, raw: db, calls };
}

describe("business plans", () => {
  it("Pro lapses on its own when planUntil passes", () => {
    expect(effectivePlan({ plan: "PRO", planUntil: new Date("2027-01-01") }, now)).toBe("PRO");
    expect(effectivePlan({ plan: "PRO", planUntil: new Date("2026-11-01") }, now)).toBe("FREE");
    expect(effectivePlan({ plan: "FREE", planUntil: null }, now)).toBe("FREE");
  });
  it("only the owner can request Pro, and not twice", async () => {
    expect(await code(requestUpgrade(fake({ role: "MANAGER" }).db, { id: "u", role: "user" }, "s1", now))).toBe("forbidden");
    expect(await code(requestUpgrade(fake({ role: "OWNER", plan: "PRO", until: new Date("2027-01-01") }).db, { id: "u", role: "user" }, "s1", now))).toBe("already_pro");
    const f = fake({ role: "OWNER" });
    expect(await code(requestUpgrade(f.db, { id: "u", role: "user" }, "s1", now))).toBe("ok");
    expect(f.raw.auditLog.create).toHaveBeenCalledOnce();
  });
  it("admin sets Pro for N months (audited); non-admins and admins without 2FA are refused", async () => {
    const f = fake();
    const r = await applyAdminPlanAction(f.db, admin, { action: "setPlan", sellerId: "s1", plan: "PRO", months: 2 }, now);
    expect(r.planUntil?.toISOString().slice(0, 10)).toBe("2027-01-30");
    expect(f.raw.auditLog.create).toHaveBeenCalledOnce();
    expect(await code(applyAdminPlanAction(fake().db, { id: "m", role: "moderator", twoFactor: { enrolled: true, verified: true } }, { action: "setPlan", sellerId: "s1", plan: "PRO" }, now))).toBe("forbidden");
    expect(await code(applyAdminPlanAction(fake().db, { id: "a", role: "admin" }, { action: "setPlan", sellerId: "s1", plan: "PRO" }, now))).toBe("TWO_FACTOR_REQUIRED");
  });
  it("only live products of verified businesses can be sponsored; stopping always works", async () => {
    expect(await code(applyAdminPlanAction(fake({ sellerStatus: "UNVERIFIED" }).db, admin, { action: "sponsor", productId: "p1", days: 7 }, now))).toBe("not_sponsorable");
    expect(await code(applyAdminPlanAction(fake({ productStatus: "PENDING" }).db, admin, { action: "sponsor", productId: "p1", days: 7 }, now))).toBe("not_sponsorable");
    expect(await code(applyAdminPlanAction(fake({ productStatus: "PENDING" }).db, admin, { action: "sponsor", productId: "p1", days: 0 }, now))).toBe("ok");
    const f = fake();
    const r = await applyAdminPlanAction(f.db, admin, { action: "sponsor", productId: "p1", days: 7 }, now);
    expect(r.sponsoredUntil?.toISOString().slice(0, 10)).toBe("2026-12-08");
  });
});
