import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));
vi.mock("./storage", () => ({ getImageResolver: () => ({}) }));
vi.mock("./seller-views", () => ({ getSellerDashboard: vi.fn() }));
vi.mock("./product-import/settings", () => ({ getImportSettings: vi.fn(async () => ({ enabled: true })) }));

import type { Db } from "./db";
import { loadSellerAnalytics, loadSellerHub } from "./seller-hub";
import { getSellerDashboard } from "./seller-views";

const dash = {
  seller: { id: "s1", slug: "acme", name: "Acme", status: "VERIFIED", verifiedDomain: "acme.com", verifiedAt: null, closedAt: null },
  role: "OWNER", canManage: true, canRemove: true, selfId: "u1",
  invitations: [], claims: [{ status: "PENDING" }],
  members: [{ userId: "u1", role: "OWNER", handle: "owner", displayName: "Owner" }],
};
const products = [
  { id: "p1", slug: "a", name: "A", description: null, status: "ACTIVE", ratingAverage: 4, reviewCount: 3, purchaseUrl: null, storePlatform: null, priceLabel: null, outboundClicks: 10, createdAt: new Date(1000), category: { name: "Tech" }, images: [] },
  { id: "p2", slug: "b", name: "B", description: null, status: "ACTIVE", ratingAverage: 2, reviewCount: 1, purchaseUrl: null, storePlatform: null, priceLabel: null, outboundClicks: 5, createdAt: new Date(2000), category: { name: "Home" }, images: [] },
];
const reviews = [
  { id: "r1", rating: 5, title: "t", body: "b", publishedAt: new Date(1), verifiedPurchaseAt: null, sellerReplies: [], author: { handle: "x", displayName: "X" }, product: { slug: "a", name: "A" } },
  { id: "r2", rating: 5, title: "t", body: "b", publishedAt: new Date(2), verifiedPurchaseAt: null, sellerReplies: [], author: { handle: "y", displayName: "Y" }, product: { slug: "a", name: "A" } },
  { id: "r3", rating: 2, title: "t", body: "b", publishedAt: new Date(3), verifiedPurchaseAt: null, sellerReplies: [], author: { handle: "z", displayName: "Z" }, product: { slug: "b", name: "B" } },
];
const fakeDb = (over: Record<string, unknown> = {}) => ({
  product: { findMany: vi.fn(async () => products) },
  review: { findMany: vi.fn(async () => reviews), count: vi.fn(async () => 0) },
  seller: { findUnique: vi.fn(async () => ({ plan: "FREE", planUntil: null, planRequestedAt: null })) },
  reviewRequest: { count: vi.fn(async () => 0) },
  ...over,
}) as unknown as Db;
const actor = { id: "u1", role: "user" as const };

describe("seller hub API helpers", () => {
  it("loadSellerHub returns null for non-members", async () => {
    vi.mocked(getSellerDashboard).mockResolvedValueOnce(null);
    expect(await loadSellerHub(fakeDb(), actor, "s1", {})).toBeNull();
  });

  it("loadSellerHub: KPIs, star counts, mapped products, verified flag and open claim", async () => {
    vi.mocked(getSellerDashboard).mockResolvedValueOnce(dash as never);
    const out = (await loadSellerHub(fakeDb(), actor, "s1", {}))!;
    expect(out.seller).toMatchObject({ id: "s1", verified: true, verifiedDomain: "acme.com" });
    expect(out).toMatchObject({ role: "OWNER", canManage: true, canRemove: true, openClaim: true, amazonImport: true });
    // weighted average: (4*3 + 2*1) / 4 = 3.5
    expect(out.kpis).toEqual({ products: 2, clicks: 15, reviews: 4, averageRating: 3.5 });
    expect(out.starCounts).toEqual([{ star: 5, count: 2 }, { star: 4, count: 0 }, { star: 3, count: 0 }, { star: 2, count: 1 }, { star: 1, count: 0 }]);
    expect(out.products[0]).toMatchObject({ id: "p1", categoryName: "Tech", ratingAverage: 4, thumbUrl: null, createdAt: new Date(1000).toISOString() });
    expect(out.reviews).toHaveLength(3);
  });

  it("loadSellerAnalytics: null for non-members; Free plan has totals but no daily/perProduct", async () => {
    vi.mocked(getSellerDashboard).mockResolvedValueOnce(null);
    expect(await loadSellerAnalytics(fakeDb(), actor, "s1")).toBeNull();

    vi.mocked(getSellerDashboard).mockResolvedValueOnce(dash as never);
    const out = (await loadSellerAnalytics(fakeDb(), actor, "s1"))!;
    expect(out).toMatchObject({ seller: { id: "s1", name: "Acme" }, plan: "FREE", isOwner: true, planRequested: false, planUntil: null, daily: null, perProduct: null });
    expect(out.totals.products).toBe(2);
    expect(out.totals.clicks).toBe(15);
    expect(out.requests).toEqual({ last30: 0, reviews30: 0, conversion: null });
    expect(out.response).toMatchObject({ reviews90: 3, replied: 0, rate: 0, fastResponder: false });
  });
});
