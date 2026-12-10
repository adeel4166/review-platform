import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import type { Db } from "./db";
import { listCategoryCounts } from "./home-stats";
import { getOwnReview } from "./reviews";

describe("listCategoryCounts (GET /api/categories)", () => {
  it("sorts by product count then name, and respects take", async () => {
    const rows = [
      { id: "1", slug: "b", name: "B", _count: { products: 2 } },
      { id: "2", slug: "a", name: "A", _count: { products: 2 } },
      { id: "3", slug: "c", name: "C", _count: { products: 9 } },
    ];
    const db = { category: { findMany: vi.fn(async () => rows) } } as unknown as Db;
    expect((await listCategoryCounts(db, 200)).map((c) => c.slug)).toEqual(["c", "a", "b"]);
    expect(await listCategoryCounts(db, 1)).toEqual([{ id: "3", slug: "c", name: "C", count: 9 }]);
  });
});

describe("getOwnReview (GET /api/reviews/[id])", () => {
  const row = {
    id: "r1", productId: "p1", rating: 4, title: "t", body: "long enough body", status: "PUBLISHED",
    currentVersion: 3, publishedVersion: 2, incentive: "NONE", createdAt: new Date(1000), updatedAt: new Date(2000),
    product: { slug: "p", name: "P" },
  };
  const make = (found: unknown) => {
    const findFirst = vi.fn<(a: unknown) => Promise<unknown>>(async () => found);
    return { db: { review: { findFirst } } as unknown as Db, findFirst };
  };

  it("returns the author's review with version and ISO dates, scoped to the author", async () => {
    const { db, findFirst } = make(row);
    const out = await getOwnReview(db, "u1", "r1");
    expect(out).toMatchObject({ id: "r1", currentVersion: 3, editable: true, createdAt: new Date(1000).toISOString(), product: { slug: "p" } });
    const where = (findFirst.mock.calls[0]?.[0] as { where: { authorId: string; id: string } }).where;
    expect(where).toMatchObject({ id: "r1", authorId: "u1" });
  });

  it("is not editable once rejected or removed", async () => {
    expect((await getOwnReview(make({ ...row, status: "REJECTED" }).db, "u1", "r1")).editable).toBe(false);
    expect((await getOwnReview(make({ ...row, status: "REMOVED" }).db, "u1", "r1")).editable).toBe(false);
  });

  it("404 when missing or someone else's", async () => {
    await expect(getOwnReview(make(null).db, "u2", "r1")).rejects.toMatchObject({ status: 404 });
  });
});
