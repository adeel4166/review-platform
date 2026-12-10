import { cloudinaryDeliveryUrl } from "@rp/core";
import { mediaUrlFor } from "./feed";
import type { UserPostItem } from "./social";

/** Profile grid thumbnail: a still frame (9:16) for reels, the image for photos. Null without a Cloudinary cloud name. */
export function profileThumbUrl(cloudName: string, key: string, isVideo: boolean): string | null {
  if (!cloudName) return null;
  if (isVideo) return `https://res.cloudinary.com/${cloudName}/video/upload/c_fill,w_540,h_720,q_auto:good,f_jpg,so_1/${key.replace(/\.\w+$/, ".jpg")}`;
  return cloudinaryDeliveryUrl(cloudName, key);
}

/** JSON for `GET /api/users/[handle]/posts` (the profile Posts / Reels grids). Saved posts are `GET /api/me/bookmarks`. */
export function userPostsToJson({ items }: { items: UserPostItem[] }) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  return {
    items: items.map((p) => ({
      id: p.id,
      kind: p.kind,
      caption: p.caption,
      mediaUrl: mediaUrlFor(p.mediaKey),
      thumbUrl: profileThumbUrl(cloudName, p.mediaKey, p.kind === "REEL"),
      width: p.width,
      height: p.height,
      likesCount: p.likesCount,
      commentsCount: p.commentsCount,
      createdAt: p.createdAt.toISOString(),
    })),
  };
}
