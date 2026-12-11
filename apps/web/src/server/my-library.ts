import type { Db } from "./db";
import { mediaUrlFor } from "./feed";
import { reviewMediaState } from "./review-media";
import { cloudinaryDeliveryUrl, systemClock } from "@rp/core";
import { listMyCases } from "./m6-ui";

/** Grid thumbnail of a saved post: a still frame for reels, the image itself for photos (Cloudinary only, else null). */
export function savedThumbUrl(cloudName: string, key: string, isVideo: boolean): string | null {
  if (!cloudName) return null;
  if (isVideo) return `https://res.cloudinary.com/${cloudName}/video/upload/c_fill,w_540,h_540,q_auto:good,f_jpg,so_1/${key.replace(/\.\w+$/, ".jpg")}`;
  return cloudinaryDeliveryUrl(cloudName, key);
}

/** The viewer's saved posts, newest save first (web `/bookmarks` and `GET /api/me/bookmarks`). */
export async function listMyBookmarks(db: Db, userId: string) {
  return db.socialPostBookmark.findMany({
    where: { userId, post: { status: "PUBLISHED", author: { status: "ACTIVE" } } },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: {
      post: {
        select: {
          id: true,
          kind: true,
          caption: true,
          mediaKey: true,
          likesCount: true,
          commentsCount: true,
          author: { select: { handle: true, displayName: true } },
        },
      },
    },
  });
}

type Saved = Awaited<ReturnType<typeof listMyBookmarks>>;

export function bookmarksToJson(saved: Saved) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  return {
    items: saved.map(({ post: p }) => ({
      id: p.id,
      kind: p.kind,
      caption: p.caption,
      mediaUrl: mediaUrlFor(p.mediaKey),
      thumbUrl: savedThumbUrl(cloudName, p.mediaKey, p.kind === "REEL"),
      likesCount: p.likesCount,
      commentsCount: p.commentsCount,
      author: p.author,
    })),
  };
}

/** The author's own reviews plus the moderation decisions on their content (web `/account/submissions` and `GET /api/me/submissions`). */
/** HIDDEN with an open moderation case = still being checked, shown as PENDING ("In moderation"). */
export const reviewDisplayStatus = (status: string, openCase: boolean): string => (status === "HIDDEN" && openCase ? "PENDING" : status);

export async function listMySubmissions(db: Db, userId: string, now: Date = systemClock.now()) {
  const [{ items }, reviews] = await Promise.all([
    listMyCases(db, userId, now),
    db.review.findMany({
      where: { authorId: userId, status: { not: "DELETED" } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, rating: true, title: true, status: true, createdAt: true, verifiedPurchaseAt: true, product: { select: { name: true, slug: true } },
        media: { where: { detachedInVersion: null }, select: { kind: true, status: true, bucket: true }, orderBy: { createdAt: "asc" } },
        cases: { where: { status: { not: "RESOLVED" } }, select: { id: true }, take: 1 } },
    }),
  ]);
  // QA: a review held while its moderation case is open is "In moderation" everywhere (it used to read "Hidden" here and
  // "Under review" in the decisions list).
  return { cases: items, reviews: reviews.map(({ cases: open, ...r }) => ({ ...r, status: reviewDisplayStatus(r.status, (open ?? []).length > 0) })) };
}

type Submissions = Awaited<ReturnType<typeof listMySubmissions>>;

export function submissionsToJson({ cases, reviews }: Submissions) {
  return {
    reviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      status: r.status,
      verified: !!r.verifiedPurchaseAt,
      createdAt: r.createdAt.toISOString(),
      product: r.product,
      // Additive: each attached file's safety-check state (CHECKING / READY / LIVE / FAILED), never a URL.
      media: (r.media ?? []).map((m) => ({ kind: m.kind, state: reviewMediaState(m) })),
    })),
    decisions: cases.map((c) => ({ id: c.id, title: c.title, kind: c.kind, holdExpiresAt: c.holdExpiresAt ?? null })),
  };
}
