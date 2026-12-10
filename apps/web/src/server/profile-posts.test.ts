import { describe, expect, it, vi } from "vitest";

vi.mock("./storage", () => ({ getImageResolver: () => ({}) }));

import { profileThumbUrl, userPostsToJson } from "./profile-posts";
import type { UserPostItem } from "./social";

const items: UserPostItem[] = [
  { id: "p1", kind: "PHOTO", caption: "a", mediaKey: "p/1/photo.webp", width: 800, height: 600, likesCount: 2, commentsCount: 1, createdAt: new Date(1000) },
  { id: "p2", kind: "REEL", caption: "b", mediaKey: "p/2/reel.mp4", width: null, height: null, likesCount: 0, commentsCount: 0, createdAt: new Date(2000) },
];

describe("userPostsToJson (GET /api/users/[handle]/posts)", () => {
  it("maps media keys to URLs and a 9:16 still frame for reels", () => {
    process.env.MEDIA_PUBLIC_BASE_URL = "https://cdn.example";
    process.env.CLOUDINARY_CLOUD_NAME = "demo";
    const out = userPostsToJson({ items });
    expect(out.items[0]).toMatchObject({ id: "p1", mediaUrl: "https://cdn.example/p/1/photo.webp", width: 800, createdAt: new Date(1000).toISOString() });
    expect(out.items[1]!.thumbUrl).toContain("h_720");
    expect(out.items[1]!.thumbUrl).toContain("reel.jpg");
  });

  it("thumbnail is null without a Cloudinary cloud name", () => {
    expect(profileThumbUrl("", "p/1/photo.webp", false)).toBeNull();
  });
});
