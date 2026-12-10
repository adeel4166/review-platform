import { describe, expect, it, vi } from "vitest";
import type { Db } from "./db";
import { profileHeaderExtras } from "./profile-header";

function fakeDb(o: { followId?: string; blocked?: boolean } = {}) {
  return {
    user: { findUnique: vi.fn<(a: unknown) => Promise<{ id: string } | null>>(async () => ({ id: "u2" })) },
    follow: { findFirst: vi.fn<(a: unknown) => Promise<{ id: string } | null>>(async () => (o.followId ? { id: o.followId } : null)) },
    userBlock: { findUnique: vi.fn<(a: unknown) => Promise<{ blockerId: string } | null>>(async () => (o.blocked ? { blockerId: "u1" } : null)) },
  };
}

const profile = { handle: "sam", avatarKey: "u/u2/avatar.webp", coverKey: null };
const env = { MEDIA_PUBLIC_STORE: "cloudinary", CLOUDINARY_CLOUD_NAME: "demo" };

describe("profileHeaderExtras (GET /api/users/[handle], mobile fields)", () => {
  it("adds the id, a Cloudinary avatar URL and the viewer's follow state", async () => {
    const db = fakeDb({ followId: "f1" });
    const out = await profileHeaderExtras(db as unknown as Db, profile, "u1", env);
    expect(out).toMatchObject({ id: "u2", coverUrl: null, viewer: { signedIn: true, isSelf: false, followId: "f1", blocked: false } });
    expect(out.avatarUrl).toContain("demo");
    expect(db.follow.findFirst.mock.calls[0]![0]).toMatchObject({ where: { followerId: "u1", followedUserId: "u2", targetType: "USER" } });
  });

  it("signed out or own profile: no follow lookups", async () => {
    const db = fakeDb();
    expect((await profileHeaderExtras(db as unknown as Db, profile, null, env)).viewer).toEqual({ signedIn: false, isSelf: false, followId: null, blocked: false });
    expect((await profileHeaderExtras(db as unknown as Db, profile, "u2", env)).viewer.isSelf).toBe(true);
    expect(db.follow.findFirst).not.toHaveBeenCalled();
  });

  it("reports a block by the viewer, and no URLs without Cloudinary", async () => {
    const out = await profileHeaderExtras(fakeDb({ blocked: true }) as unknown as Db, profile, "u1", {});
    expect(out.viewer.blocked).toBe(true);
    expect(out.avatarUrl).toBeNull();
  });
});
