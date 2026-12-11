import { describe, expect, it, vi, beforeEach } from "vitest";
import { HttpError } from "../http";
import type { Db } from "../db";
import type { Actor } from "../session";
import { monthlyRevenue } from "./dashboard";
import { bulkSetUserStatus, setUserStatus } from "./users";
import { deleteCategory, mergeProducts, slugify, wouldCycle } from "./catalog";
import { DEFAULT_SETTINGS, assertRegistrationOpen, readSiteSettings, resetSettingsCache } from "./settings";
import { FANOUT_BATCH, announcementInput, sendAnnouncement } from "./announcements";
import { csvCell } from "./audit";
import { isReportMisuse } from "./fraud";
import { paddleSubscriptionUrl } from "./billing";

const now = new Date("2026-12-11T00:00:00Z");
const admin: Actor = { id: "a1", role: "admin" };
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof HttpError ? e.code : String(e)));
const asDb = (x: unknown) => x as Db;

describe("dashboard", () => {
  it("MRR counts yearly plans as a twelfth", () => {
    expect(monthlyRevenue([{ planType: "MONTHLY" }, { planType: "YEARLY" }, { planType: null }])).toBe(29.17);
    expect(monthlyRevenue([])).toBe(0);
  });
});

function userDb(target: { status: string; roles: string[] } | null) {
  const tx = {
    user: { update: vi.fn<(a: unknown) => Promise<object>>(async () => ({})) },
    userSession: { updateMany: vi.fn<(a: unknown) => Promise<{ count: number }>>(async () => ({ count: 2 })) },
    auditLog: { create: vi.fn<(a: unknown) => Promise<object>>(async () => ({})) },
  };
  return {
    tx,
    user: { findUnique: vi.fn(async () => (target ? { status: target.status, roles: target.roles.map((role) => ({ role })) } : null)) },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
}

describe("user status", () => {
  it("suspending signs the user out everywhere and is audited", async () => {
    const db = userDb({ status: "ACTIVE", roles: [] });
    expect(await setUserStatus(asDb(db), admin, "u1", { status: "SUSPENDED", reason: "review farm" }, now)).toEqual({ status: "SUSPENDED", changed: true });
    expect(db.tx.user.update.mock.calls[0]?.[0]).toEqual({ where: { id: "u1" }, data: { status: "SUSPENDED" } });
    expect(db.tx.userSession.updateMany.mock.calls[0]?.[0]).toMatchObject({ where: { userId: "u1", revokedAt: null }, data: { revokedAt: now } });
    expect(db.tx.auditLog.create.mock.calls[0]?.[0]).toMatchObject({ data: { action: "user.status.suspended", actorId: "a1", metadata: { from: "ACTIVE", to: "SUSPENDED", reason: "review farm" } } });
  });
  it("reactivating does not revoke sessions; same status is a no-op", async () => {
    const db = userDb({ status: "BANNED", roles: [] });
    await setUserStatus(asDb(db), admin, "u1", { status: "ACTIVE", reason: "appeal won" }, now);
    expect(db.tx.userSession.updateMany).not.toHaveBeenCalled();
    expect(await setUserStatus(asDb(userDb({ status: "ACTIVE", roles: [] })), admin, "u1", { status: "ACTIVE", reason: "x x" })).toEqual({ status: "ACTIVE", changed: false });
  });
  it("self, staff (for admins), super admins and unknown users are refused", async () => {
    expect(await code(setUserStatus(asDb(userDb({ status: "ACTIVE", roles: [] })), admin, "a1", { status: "BANNED", reason: "xxx" }))).toBe("self_action");
    expect(await code(setUserStatus(asDb(userDb({ status: "ACTIVE", roles: ["MODERATOR"] })), admin, "u1", { status: "BANNED", reason: "xxx" }))).toBe("staff_protected");
    expect(await code(setUserStatus(asDb(userDb({ status: "ACTIVE", roles: ["MODERATOR"] })), { id: "s1", role: "super_admin" }, "u1", { status: "SUSPENDED", reason: "xxx" }))).toBe("ok");
    expect(await code(setUserStatus(asDb(userDb({ status: "ACTIVE", roles: ["SUPER_ADMIN"] })), { id: "s1", role: "super_admin" }, "u1", { status: "SUSPENDED", reason: "xxx" }))).toBe("staff_protected");
    expect(await code(setUserStatus(asDb(userDb(null)), admin, "u1", { status: "BANNED", reason: "xxx" }))).toBe("not_found");
  });
  it("bulk: protected accounts are skipped, not fatal", async () => {
    const r = await bulkSetUserStatus(asDb(userDb({ status: "ACTIVE", roles: [] })), admin, { userIds: ["u1", "a1", "u1"], status: "SUSPENDED", reason: "ring" }, now);
    expect(r).toEqual({ changed: 1, skipped: ["a1"] });
  });
});

describe("categories", () => {
  it("cycle detection and slugs", () => {
    const cats = [{ id: "a", parentId: null }, { id: "b", parentId: "a" }, { id: "c", parentId: "b" }];
    expect(wouldCycle(cats, "a", "c")).toBe(true);
    expect(wouldCycle(cats, "c", "a")).toBe(false);
    expect(slugify("Home & Kitchen — Café")).toBe("home-kitchen-cafe");
  });
  function catDb(o: { children?: number; products?: number }) {
    const tx = { product: { updateMany: vi.fn<(a: unknown) => Promise<object>>(async () => ({})) }, category: { delete: vi.fn(async () => ({})) }, auditLog: { create: vi.fn(async () => ({})) } };
    return {
      tx,
      category: { findUnique: vi.fn(async () => ({ id: "x", name: "X" })), count: vi.fn(async () => o.children ?? 0) },
      product: { count: vi.fn(async () => o.products ?? 0) },
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    };
  }
  it("delete needs empty children and a target for its products", async () => {
    expect(await code(deleteCategory(asDb(catDb({ children: 1 })), admin, "c1", {}))).toBe("category_has_children");
    expect(await code(deleteCategory(asDb(catDb({ products: 4 })), admin, "c1", {}))).toBe("category_not_empty");
    const db = catDb({ products: 4 });
    expect(await deleteCategory(asDb(db), admin, "c1", { moveTo: "c2" })).toEqual({ deleted: true, movedProducts: 4 });
    expect(db.tx.product.updateMany.mock.calls[0]?.[0]).toEqual({ where: { categoryId: "c1" }, data: { categoryId: "c2" } });
  });
});

describe("product merge", () => {
  function mergeDb(dstStatus = "ACTIVE") {
    const reviews: Record<string, { id: string; authorId: string }[]> = { src: [{ id: "r1", authorId: "u1" }, { id: "r2", authorId: "u2" }], dst: [{ id: "r3", authorId: "u2" }] };
    const tx = {
      review: {
        findMany: vi.fn(async (a: { where: { productId: string } }) => (reviews[a.where.productId] ?? []).map((r) => ({ ...r, rating: 5, status: "PUBLISHED", verifiedPurchaseAt: null, aggregateExcludedAt: null }))),
        updateMany: vi.fn<(a: unknown) => Promise<object>>(async () => ({})),
      },
      product: { update: vi.fn<(a: unknown) => Promise<object>>(async () => ({})), updateMany: vi.fn(async () => ({})) },
      auditLog: { create: vi.fn<(a: unknown) => Promise<object>>(async () => ({})) },
    };
    return {
      tx,
      product: { findUnique: vi.fn(async (a: { where: { id: string } }) => ({ id: a.where.id, name: a.where.id, status: a.where.id === "dst" ? dstStatus : "ACTIVE", mergedIntoId: null })) },
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    };
  }
  it("moves reviews except where the author already reviewed the target, then marks the duplicate MERGED", async () => {
    const db = mergeDb();
    expect(await mergeProducts(asDb(db), admin, "src", { targetId: "dst", reason: "duplicate" }, now)).toEqual({ moved: 1, kept: 1 });
    expect(db.tx.review.updateMany.mock.calls[0]?.[0]).toEqual({ where: { id: { in: ["r1"] } }, data: { productId: "dst" } });
    expect(db.tx.product.update.mock.calls[0]?.[0]).toEqual({ where: { id: "src" }, data: { status: "MERGED", mergedIntoId: "dst", sponsoredUntil: null } });
    expect(db.tx.auditLog.create.mock.calls[0]?.[0]).toMatchObject({ data: { action: "product.merge", metadata: { into: "dst", moved: 1, kept: 1 } } });
  });
  it("refuses merging into itself or into a product that is not live", async () => {
    expect(await code(mergeProducts(asDb(mergeDb()), admin, "src", { targetId: "src", reason: "xxx" }))).toBe("validation_error");
    expect(await code(mergeProducts(asDb(mergeDb("ARCHIVED")), admin, "src", { targetId: "dst", reason: "xxx" }))).toBe("target_not_active");
  });
});

describe("site settings", () => {
  beforeEach(() => resetSettingsCache());
  it("invalid rows fall back to defaults; a client without the table gets defaults", async () => {
    const db = { siteSetting: { findMany: vi.fn(async () => [{ key: "registrationOpen", value: "nope" }, { key: "postsNeedApproval", value: true }, { key: "unknown", value: 1 }]) } };
    expect(await readSiteSettings(db as never)).toEqual({ ...DEFAULT_SETTINGS, postsNeedApproval: true });
    expect(await readSiteSettings({})).toEqual(DEFAULT_SETTINGS);
  });
  it("closed sign-ups refuse registration", async () => {
    const db = { siteSetting: { findMany: vi.fn(async () => [{ key: "registrationOpen", value: false }]) } };
    expect(await code(assertRegistrationOpen(db as never))).toBe("registration_closed");
  });
});

describe("announcements", () => {
  it("only in-app paths or https links", () => {
    expect(announcementInput.safeParse({ title: "Hi there", body: "News", audience: "all", url: "/pricing" }).success).toBe(true);
    expect(announcementInput.safeParse({ title: "Hi there", body: "News", audience: "all", url: "//evil.com" }).success).toBe(false);
    expect(announcementInput.safeParse({ title: "Hi there", body: "News", audience: "all", url: "javascript:alert(1)" }).success).toBe(false);
  });
  it("fans out in batches and skips users who turned announcements off", async () => {
    const ids = Array.from({ length: FANOUT_BATCH + 2 }, (_, i) => `u${String(i).padStart(5, "0")}`);
    const created: unknown[] = [];
    const db = {
      announcement: { create: vi.fn(async () => ({ id: "an1" })), update: vi.fn(async () => ({})) },
      notificationPreference: { findMany: vi.fn(async () => [{ userId: "u00001" }]) },
      user: { findMany: vi.fn(async (a: { where: { id?: { gt: string } } }) => { const from = a.where.id ? ids.indexOf(a.where.id.gt) + 1 : 0; return ids.slice(from, from + FANOUT_BATCH).map((id) => ({ id })); }) },
      notification: { createMany: vi.fn(async (a: { data: unknown[] }) => { created.push(...a.data); return { count: a.data.length }; }) },
      auditLog: { create: vi.fn(async () => ({})) },
    };
    const r = await sendAnnouncement(asDb(db), admin, { title: "Hello", body: "World", audience: "all" }, now);
    expect(r).toEqual({ id: "an1", recipients: ids.length - 1 });
    expect(db.notification.createMany).toHaveBeenCalledTimes(2);
    expect(created[0]).toMatchObject({ type: "SYSTEM_ANNOUNCEMENT", groupKey: "ann:an1", data: { title: "Hello", body: "World" } });
  });
});

describe("small rules", () => {
  it("CSV cells are quoted and spreadsheet formulas neutralised", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(null)).toBe("");
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
  });
  it("report misuse needs enough reports and a high unfounded share", () => {
    expect(isReportMisuse(4, 4)).toBe(false);
    expect(isReportMisuse(10, 7)).toBe(true);
    expect(isReportMisuse(10, 6)).toBe(false);
  });
  it("Paddle dashboard link follows the environment", () => {
    expect(paddleSubscriptionUrl("sub_1", "production")).toBe("https://vendors.paddle.com/subscriptions-v2/sub_1");
    expect(paddleSubscriptionUrl("sub_1", "sandbox")).toContain("sandbox-vendors");
  });
});
