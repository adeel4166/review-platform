import { describe, expect, it, vi } from "vitest";

vi.mock("./storage", () => ({ getImageResolver: () => ({}) }));

import type { Db } from "./db";
import { loadPostDetail, postDetailToJson } from "./post-detail";

const row = { id: "p1", authorId: "u2", kind: "REEL", caption: "hi", mediaKey: "p/x/reel.mp4", likesCount: 3, commentsCount: 1, createdAt: new Date(1000), author: { handle: "ali", displayName: "Ali", trustBand: "NEW" } };

function fakeDb(post: unknown) {
  return {
    socialPost: { findFirst: vi.fn(async () => post) },
    socialPostLike: { findUnique: vi.fn(async () => ({ postId: "p1" })) },
    socialPostBookmark: { findUnique: vi.fn(async () => null) },
    follow: { findFirst: vi.fn(async () => ({ id: "f1" })) },
  } as unknown as Db;
}

describe("loadPostDetail / postDetailToJson (GET /api/posts/[id])", () => {
  it("returns null for a missing or hidden post", async () => {
    expect(await loadPostDetail(fakeDb(null), "nope", "u1")).toBeNull();
  });

  it("returns the post with viewer state and a resolved media URL", async () => {
    process.env.MEDIA_PUBLIC_BASE_URL = "https://cdn.example/";
    const out = postDetailToJson((await loadPostDetail(fakeDb(row), "p1", "u1"))!);
    expect(out.post).toMatchObject({
      id: "p1",
      kind: "REEL",
      mediaUrl: "https://cdn.example/p/x/reel.mp4",
      createdAt: new Date(1000).toISOString(),
      author: { id: "u2", handle: "ali" },
      viewer: { liked: true, saved: false, followId: "f1", isOwn: false },
    });
  });

  it("anonymous viewers get empty viewer state and no per-user lookups", async () => {
    const db = fakeDb(row);
    const d = (await loadPostDetail(db, "p1", null))!;
    expect(d.viewer).toEqual({ liked: false, saved: false, followId: null, isOwn: false });
    expect((db as unknown as { socialPostLike: { findUnique: ReturnType<typeof vi.fn> } }).socialPostLike.findUnique).not.toHaveBeenCalled();
  });

  it("the author viewing their own post is isOwn and is not looked up as a follow", async () => {
    const db = fakeDb(row);
    const d = (await loadPostDetail(db, "p1", "u2"))!;
    expect(d.viewer.isOwn).toBe(true);
    expect(d.viewer.followId).toBeNull();
  });
});
