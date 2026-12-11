import { describe, expect, it, vi } from "vitest";

vi.mock("./storage", () => ({ getImageResolver: () => ({}) }));

import type { Db } from "./db";
import { bookmarksToJson, listMyBookmarks, listMySubmissions, reviewDisplayStatus, savedThumbUrl, submissionsToJson } from "./my-library";

const author = { handle: "ali", displayName: "Ali" };
const saved = [
  { post: { id: "p1", kind: "PHOTO", caption: "a", mediaKey: "p/1/photo.webp", likesCount: 2, commentsCount: 1, author } },
  { post: { id: "p2", kind: "REEL", caption: "b", mediaKey: "p/2/reel.mp4", likesCount: 0, commentsCount: 0, author } },
];

describe("my library (GET /api/me/bookmarks, /api/me/submissions)", () => {
  it("bookmarks: queries only the viewer's saved, visible posts and maps to JSON with thumbnails", async () => {
    process.env.MEDIA_PUBLIC_BASE_URL = "https://cdn.example";
    process.env.CLOUDINARY_CLOUD_NAME = "demo";
    const findMany = vi.fn<(a: unknown) => Promise<typeof saved>>(async () => saved);
    const db = { socialPostBookmark: { findMany } } as unknown as Db;
    const out = bookmarksToJson(await listMyBookmarks(db, "u1"));
    expect(findMany.mock.calls[0]![0]).toMatchObject({ where: { userId: "u1", post: { status: "PUBLISHED", author: { status: "ACTIVE" } } }, take: 60 });
    expect(out.items[0]).toMatchObject({ id: "p1", mediaUrl: "https://cdn.example/p/1/photo.webp", likesCount: 2, author });
    expect(out.items[1]!.thumbUrl).toContain("/video/upload/");
    expect(out.items[1]!.thumbUrl).toContain("reel.jpg");
  });

  it("savedThumbUrl is null without a Cloudinary cloud name", () => {
    expect(savedThumbUrl("", "p/1/photo.webp", false)).toBeNull();
  });

  it("submissions: own non-deleted reviews plus decisions, dates as ISO strings", async () => {
    const rows = [
      { id: "r1", rating: 5, title: "Great", status: "PUBLISHED", createdAt: new Date(1000), verifiedPurchaseAt: new Date(500) as Date | null, product: { name: "Phone", slug: "phone" }, media: [{ kind: "IMAGE", status: "READY", bucket: "PUBLIC" }] },
      { id: "r2", rating: 2, title: "Meh", status: "PENDING", createdAt: new Date(2000), verifiedPurchaseAt: null, product: { name: "Case", slug: "case" }, media: [{ kind: "IMAGE", status: "PROCESSING", bucket: "INGEST" }, { kind: "VIDEO", status: "FAILED", bucket: "INGEST" }] },
    ];
    const reviewFind = vi.fn<(a: unknown) => Promise<typeof rows>>(async () => rows);
    const caseFind = vi.fn(async () => []);
    const db = { review: { findMany: reviewFind }, moderationCase: { findMany: caseFind } } as unknown as Db;
    const out = submissionsToJson(await listMySubmissions(db, "u1", new Date(0)));
    expect(reviewFind.mock.calls[0]![0]).toMatchObject({ where: { authorId: "u1", status: { not: "DELETED" } } });
    expect(out.reviews).toEqual([
      { id: "r1", rating: 5, title: "Great", status: "PUBLISHED", verified: true, createdAt: new Date(1000).toISOString(), product: { name: "Phone", slug: "phone" }, media: [{ kind: "IMAGE", state: "LIVE" }] },
      { id: "r2", rating: 2, title: "Meh", status: "PENDING", verified: false, createdAt: new Date(2000).toISOString(), product: { name: "Case", slug: "case" }, media: [{ kind: "IMAGE", state: "CHECKING" }, { kind: "VIDEO", state: "FAILED" }] },
    ]);
    expect(out.decisions).toEqual([]);
  });

  it("QA: a HIDDEN review with an open moderation case reads as in moderation (PENDING), like the decisions list", async () => {
    const base = { rating: 4, title: "t", createdAt: new Date(1000), verifiedPurchaseAt: null, product: { name: "P", slug: "p" }, media: [] };
    const rows = [
      { id: "a", status: "HIDDEN", cases: [{ id: "c1" }], ...base },
      { id: "b", status: "HIDDEN", cases: [], ...base },
    ];
    const db = { review: { findMany: vi.fn(async () => rows) }, moderationCase: { findMany: vi.fn(async () => []) } } as unknown as Db;
    const out = submissionsToJson(await listMySubmissions(db, "u1", new Date(0)));
    expect(out.reviews.map((r) => r.status)).toEqual(["PENDING", "HIDDEN"]);
    expect(reviewDisplayStatus("PUBLISHED", true)).toBe("PUBLISHED");
  });
});
