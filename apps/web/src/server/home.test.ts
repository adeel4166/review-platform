import { describe, expect, it, vi } from "vitest";

vi.mock("./storage", () => ({ getImageResolver: () => ({}) }));
vi.mock("./ttl-cache", () => ({ cached: async (_k: string, _ttl: number, fn: () => Promise<unknown>) => fn() }));
vi.mock("./home-stats", () => ({
  getHomeStats: async () => ({ verifiedReviews: 1, productsReviewed: 2, reviewsPublished: 3, averageRating: 4.5, asOf: "2026-12-09" }),
  listCategoryCounts: async () => [{ id: "c1", slug: "tech", name: "Tech", count: 7 }],
}));
vi.mock("./products", () => ({ listProducts: async () => ({ items: [{ id: "pr1", slug: "phone", name: "Phone" }] }) }));

import type { Db } from "./db";
import { loadHome } from "./home";
import { loadProductContext } from "./product-context";

const creators = [{ id: "u9", handle: "sara", displayName: "Sara", _count: { socialPosts: 4, reviews: 2 } }];

describe("loadHome (GET /api/home)", () => {
  it("anonymous: categories, trending and stats, no suggested creators", async () => {
    const db = { user: { findMany: vi.fn() }, follow: { findMany: vi.fn() } } as unknown as Db;
    const out = await loadHome(db, null);
    expect(out.categories[0]).toMatchObject({ slug: "tech", count: 7 });
    expect(out.trending).toHaveLength(1);
    expect(out.stats?.averageRating).toBe(4.5);
    expect(out.suggestedCreators).toEqual([]);
    expect((db as unknown as { user: { findMany: ReturnType<typeof vi.fn> } }).user.findMany).not.toHaveBeenCalled();
  });

  it("signed in: suggests creators the viewer does not follow, excluding themselves", async () => {
    const userFind = vi.fn<(a: unknown) => Promise<typeof creators>>(async () => creators);
    const db = { user: { findMany: userFind }, follow: { findMany: vi.fn(async () => [{ followedUserId: "u2" }]) } } as unknown as Db;
    const out = await loadHome(db, "u1");
    expect(userFind.mock.calls[0]![0]).toMatchObject({ where: { status: "ACTIVE", id: { notIn: ["u1", "u2"] } }, take: 5 });
    expect(out.suggestedCreators).toEqual([{ id: "u9", handle: "sara", displayName: "Sara", avatarUrl: null, postsCount: 4, reviewsCount: 2 }]);
  });
});

describe("loadProductContext (GET /api/products/[id]/context)", () => {
  const meta = { id: "pr1", purchaseUrl: "https://shop.example/x", storePlatform: "SHOPIFY", priceLabel: "Rs 500", priceUpdatedAt: new Date(1000), sellerId: "s1", createdById: "u7", seller: { name: "Acme", slug: "acme" } };
  const mk = (over: { meta?: unknown; existing?: unknown; member?: unknown; pending?: unknown } = {}) => ({
    product: { findFirst: vi.fn(async () => ("meta" in over ? over.meta : meta)) },
    review: { findFirst: vi.fn(async (a: { where: { status?: string } }) => (a.where.status === "PENDING" ? (over.pending ?? null) : (over.existing ?? null))) },
    sellerMember: { findFirst: vi.fn(async () => over.member ?? null) },
  }) as unknown as Db;

  it("returns null for a missing product", async () => {
    expect(await loadProductContext(mk({ meta: null }), "nope", null)).toBeNull();
  });

  it("anonymous viewer: seller, price and buy link, cannot review", async () => {
    const out = (await loadProductContext(mk(), "pr1", null))!;
    expect(out.seller).toEqual({ name: "Acme", slug: "acme" });
    expect(out.price).toEqual({ label: "Rs 500", updatedAt: new Date(1000).toISOString() });
    expect(out.buy).toEqual({ path: "/api/products/pr1/go", isAmazon: false, affiliate: false });
    expect(out.viewer).toMatchObject({ signedIn: false, canReview: false });
  });

  it("signed-in viewer can review unless they already did or are an insider", async () => {
    expect((await loadProductContext(mk(), "pr1", "u1"))!.viewer.canReview).toBe(true);
    expect((await loadProductContext(mk({ existing: { id: "r1" } }), "pr1", "u1"))!.viewer).toMatchObject({ canReview: false, existingReviewId: "r1" });
    expect((await loadProductContext(mk({ member: { userId: "u1" } }), "pr1", "u1"))!.viewer.canReview).toBe(false);
    expect((await loadProductContext(mk(), "pr1", "u7"))!.viewer.canReview).toBe(false); // the person who listed it
  });

  it("hides the price of Amazon-linked products and flags the affiliate tag", async () => {
    const amazon = { ...meta, purchaseUrl: "https://www.amazon.com/dp/B0?tag=x-20" };
    const out = (await loadProductContext(mk({ meta: amazon }), "pr1", null))!;
    expect(out.price.label).toBeNull();
    expect(out.buy).toMatchObject({ isAmazon: true, affiliate: true });
  });
});
