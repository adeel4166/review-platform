import { describe, expect, it, vi } from "vitest";

vi.mock("./storage", () => ({ getImageResolver: () => ({}) }));

import type { Db } from "./db";
import { FEED_PAGE, feedToJson, loadFeed } from "./feed";

const author = { handle: "ali", displayName: "Ali", trustBand: "NEW" };
const post = (id: string, ms: number, authorId = "u2") => ({
  id, authorId, kind: "PHOTO", caption: `c-${id}`, mediaKey: `p/${id}/photo.webp`, likesCount: 1, commentsCount: 0, createdAt: new Date(ms), author,
});
const review = (id: string, ms: number) => ({
  id, rating: 4, title: `t-${id}`, body: "body text", publishedAt: new Date(ms), verifiedPurchaseAt: null, verifiedBuyer: true, helpfulCount: 2, author,
  media: [], product: { id: "pr1", slug: "phone", name: "Phone", brandName: null, category: { name: "Tech" }, images: [] },
});

function fakeDb(posts: unknown[], reviews: unknown[], extra: Partial<Record<string, unknown>> = {}) {
  const calls: { post: unknown[]; review: unknown[] } = { post: [], review: [] };
  const db = {
    socialPost: { findMany: vi.fn(async (a: unknown) => { calls.post.push(a); return posts; }) },
    review: { findMany: vi.fn(async (a: unknown) => { calls.review.push(a); return reviews; }) },
    socialPostLike: { findMany: vi.fn(async () => [{ postId: "p1" }]) },
    socialPostBookmark: { findMany: vi.fn(async () => []) },
    follow: { findMany: vi.fn(async () => [{ id: "f1", followedUserId: "u2" }]) },
    ...extra,
  };
  return { db: db as unknown as Db, calls };
}

describe("loadFeed / feedToJson (GET /api/feed)", () => {
  it("merges posts and reviews newest first with viewer state and resolved media URLs", async () => {
    process.env.MEDIA_PUBLIC_BASE_URL = "https://cdn.example/";
    const { db } = fakeDb([post("p1", 3000), post("p2", 1000)], [review("r1", 2000)]);
    const out = feedToJson(await loadFeed(db, { viewerId: "u1", filter: "all" }), "u1");
    expect(out.items.map((i) => (i.type === "POST" ? i.post.id : i.review.id))).toEqual(["p1", "r1", "p2"]);
    const first = out.items[0]!;
    expect(first.type === "POST" && first.post).toMatchObject({
      mediaUrl: "https://cdn.example/p/p1/photo.webp",
      viewer: { liked: true, saved: false, followId: "f1", isOwn: false },
      author: { id: "u2", handle: "ali" },
    });
    expect(out.items[1]!.type === "REVIEW" && out.items[1]!.review).toMatchObject({ verified: true, product: { slug: "phone", categoryName: "Tech" } });
    expect(out.nextBefore).toBeNull();
  });

  it("returns a nextBefore cursor only when more items exist", async () => {
    const posts = Array.from({ length: FEED_PAGE + 1 }, (_, i) => post(`p${i}`, 100_000 - i * 10));
    const { db } = fakeDb(posts, []);
    const out = await loadFeed(db, { viewerId: null, filter: "media" });
    expect(out.items).toHaveLength(FEED_PAGE);
    expect(out.nextBefore).toBe(out.items[FEED_PAGE - 1]!.sortAt);
  });

  it("filters: media skips reviews, reviews skips posts, before is applied", async () => {
    const a = fakeDb([], []);
    await loadFeed(a.db, { viewerId: null, filter: "media", before: 5000 });
    expect(a.calls.review).toHaveLength(0);
    expect(a.calls.post[0]).toMatchObject({ where: { createdAt: { lt: new Date(5000) } } });
    const b = fakeDb([], []);
    await loadFeed(b.db, { viewerId: null, filter: "reviews" });
    expect(b.calls.post).toHaveLength(0);
  });

  it("following looks up the viewer's follows when none are passed", async () => {
    const { db, calls } = fakeDb([], []);
    await loadFeed(db, { viewerId: "u1", filter: "following" });
    expect(calls.post[0]).toMatchObject({ where: { authorId: { in: ["u2"] } } });
  });
});
