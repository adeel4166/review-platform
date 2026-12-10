import { cloudinaryDeliveryUrl } from "@rp/core";
import type { Db } from "./db";

/**
 * Extra fields for `GET /api/users/[handle]` that the mobile app needs next to `getPublicProfile` (additive, read-only):
 * the user id (follow/block take an id), ready-to-use avatar/cover URLs (the profile only carries storage keys), and the
 * viewer's own relation to the user. Call it after `getPublicProfile`, which already 404s hidden or blocking users.
 */
export async function profileHeaderExtras(
  db: Db,
  profile: { handle: string; avatarKey: string | null; coverKey: string | null },
  viewerId: string | null,
  env: Record<string, string | undefined> = process.env,
) {
  const user = await db.user.findUnique({ where: { handle: profile.handle }, select: { id: true } });
  const id = user?.id ?? "";
  const cloud = env.MEDIA_PUBLIC_STORE === "cloudinary" ? env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  const url = (key: string | null) => (key && cloud ? cloudinaryDeliveryUrl(cloud, key) : null);
  const isSelf = !!viewerId && viewerId === id;
  const [follow, block] = viewerId && id && !isSelf
    ? await Promise.all([
        db.follow.findFirst({ where: { followerId: viewerId, targetType: "USER", followedUserId: id }, select: { id: true } }),
        db.userBlock.findUnique({ where: { blockerId_blockedId: { blockerId: viewerId, blockedId: id } }, select: { blockerId: true } }),
      ])
    : [null, null];
  return {
    id,
    avatarUrl: url(profile.avatarKey),
    coverUrl: url(profile.coverKey),
    viewer: { signedIn: !!viewerId, isSelf, followId: follow?.id ?? null, blocked: !!block },
  };
}
