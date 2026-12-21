/**
 * Security audit (21 Dec 2026) regression tests:
 * - staff bypasses in seller/billing helpers and the /admin page guards need a verified second factor (m3b-spec 2.9);
 * - /welcome?next= cannot leave the site; optional-body routes still refuse cross-origin calls.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));
vi.mock("./auth", () => ({ auth: vi.fn() }));
vi.mock("./db", () => ({ db: {} }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { safeWelcomeNext } from "@/lib/callback-url";
import { sellerHasAccess, loadBillingStatus } from "./billing/service";
import { HttpError, readOptionalJson } from "./http";
import { staffPageVerdict } from "./page-auth";
import { requireSellerMember } from "./seller-requests";
import { getSellerDashboard } from "./seller-views";
import type { Actor } from "./session";
import { isVerifiedAdmin } from "./verified-staff";

const tf = (enrolled: boolean, verified: boolean) => ({ enrolled, verified });
const adminNo2fa: Actor = { id: "a1", role: "admin", twoFactor: tf(false, false) };
const adminEnrolledOnly: Actor = { id: "a1", role: "super_admin", twoFactor: tf(true, false) };
const admin2fa: Actor = { id: "a1", role: "admin", twoFactor: tf(true, true) };
const roleOnly = { id: "a1", role: "admin" } as Actor; // what the seller pages used to pass

describe("isVerifiedAdmin", () => {
  it("needs an admin role AND an enrolled + verified second factor", () => {
    expect(isVerifiedAdmin(admin2fa)).toBe(true);
    expect(isVerifiedAdmin({ role: "super_admin", twoFactor: tf(true, true) })).toBe(true);
    for (const a of [adminNo2fa, adminEnrolledOnly, roleOnly, { role: "moderator", twoFactor: tf(true, true) }, { role: "user" }, null, undefined]) {
      expect(isVerifiedAdmin(a)).toBe(false);
    }
  });
});

describe("staff page guard (/admin pages read the database directly)", () => {
  const ADMIN = new Set(["admin", "super_admin"]);
  it("sends staff without a verified second factor to 2FA setup and non-staff away", () => {
    expect(staffPageVerdict({ role: "admin", twoFactor: tf(true, true) }, ADMIN)).toBe("ok");
    expect(staffPageVerdict({ role: "admin", twoFactor: tf(false, false) }, ADMIN)).toBe("needs_2fa");
    expect(staffPageVerdict({ role: "super_admin", twoFactor: tf(true, false) }, ADMIN)).toBe("needs_2fa");
    expect(staffPageVerdict({ role: "moderator", twoFactor: tf(true, true) }, ADMIN)).toBe("not_staff");
    expect(staffPageVerdict({ role: "user", twoFactor: tf(true, true) }, ADMIN)).toBe("not_staff");
  });
});

const seller = { id: "s1", slug: "acme", name: "Acme", status: "VERIFIED", verifiedDomain: "acme.test", verifiedAt: null, closedAt: null };
function sellerDb(member: { role: string } | null) {
  return {
    seller: { findUnique: async () => ({ ...seller, plan: "FREE", planUntil: null }) },
    sellerMember: { findUnique: async () => member, findMany: async () => [] },
    sellerInvitation: { findMany: async () => [{ id: "i1", email: "secret@customer.test" }] },
    sellerOwnershipClaim: { findMany: async () => [] },
    billingSubscription: { findFirst: async () => null },
  } as never;
}

describe("seller helpers: no admin bypass without a verified second factor", () => {
  it("getSellerDashboard hides a business from an admin without 2FA (same answer as a stranger)", async () => {
    expect(await getSellerDashboard(sellerDb(null), adminNo2fa, "s1")).toBeNull();
    expect(await getSellerDashboard(sellerDb(null), roleOnly, "s1")).toBeNull();
    expect((await getSellerDashboard(sellerDb(null), admin2fa, "s1"))?.seller.id).toBe("s1");
    expect((await getSellerDashboard(sellerDb({ role: "OWNER" }), { id: "u1", role: "user" }, "s1"))?.canManage).toBe(true);
  });

  it("requireSellerMember (inbox, review requests with customer emails) refuses an admin without 2FA", async () => {
    await expect(requireSellerMember(sellerDb(null), adminNo2fa, "s1")).rejects.toMatchObject({ status: 404 });
    await expect(requireSellerMember(sellerDb(null), admin2fa, "s1")).resolves.toEqual({ role: null });
  });

  it("billing: plan exemption and status read only for 2FA-verified admins", async () => {
    expect(await sellerHasAccess(sellerDb(null), adminNo2fa, "s1")).toBe(false);
    expect(await sellerHasAccess(sellerDb(null), admin2fa, "s1")).toBe(true);
    expect(await loadBillingStatus(sellerDb(null), adminNo2fa, "s1")).toBeNull();
    expect(await loadBillingStatus(sellerDb(null), admin2fa, "s1")).not.toBeNull();
  });
});

describe("safeWelcomeNext (/welcome?next=)", () => {
  it.each(["/\\evil.example", "//evil.example", "https://evil.example", "javascript:alert(1)", "/\u0000x", "/welcome", "/welcome?next=/x"])(
    "refuses %s",
    (raw) => expect(safeWelcomeNext(raw)).toBe("/"),
  );
  it("keeps same-site paths", () => {
    expect(safeWelcomeNext("/products/x?y=1")).toBe("/products/x?y=1");
    expect(safeWelcomeNext(undefined)).toBe("/");
  });
});

describe("readOptionalJson", () => {
  const req = (headers: Record<string, string>, body?: string) => new Request("https://app.test/api/x", { method: "POST", headers: { host: "app.test", ...headers }, body });
  it("still refuses a cross-origin call", async () => {
    await expect(readOptionalJson(req({ origin: "https://evil.test" }))).rejects.toBeInstanceOf(HttpError);
    await expect(readOptionalJson(req({ "sec-fetch-site": "cross-site" }))).rejects.toMatchObject({ code: "cross_origin" });
  });
  it("treats a missing or malformed body as undefined", async () => {
    expect(await readOptionalJson(req({}))).toBeUndefined();
    expect(await readOptionalJson(req({ "content-type": "application/json" }, "{bad"))).toBeUndefined();
    expect(await readOptionalJson(req({ "content-type": "application/json" }, '{"a":1}'))).toEqual({ a: 1 });
  });
});
