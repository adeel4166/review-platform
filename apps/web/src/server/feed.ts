import { cloudinaryDeliveryUrl, productImageUrl } from "@rp/core";
import type { Db } from "./db";
import { getImageResolver } from "./storage";

export type FeedFilter = "all" | "following" | "media" | "reviews";
export const FEED_FILTERS: readonly FeedFilter[] = ["all", "following", "media", "reviews"];

/** Items per feed page (posts and reviews merged by date). */
export const FEED_PAGE = 15;

/** Public URL of a stored media key (Cloudinary or the public bucket), or null. */
export function mediaUrlFor(key: string | null | undefined): string | null {
  if (!key) return null;
  const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  return cloud ? cloudinaryDeliveryUrl(cloud, key) : `${(process.env.MEDIA_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "")}/${key}`;
}

/**
 * The home feed (web `/` and `GET /api/feed`): published photo posts / reels and product reviews merged newest first.
 * `before` (epoch ms) pages to older items; `nextBefore` is set only when more items exist.
 */
export async function loadFeed(
  db: Db,
  opts: { viewerId: string | null; filter: FeedFilter; before?: number; followedIds?: string[] },
) {
  const { viewerId, filter, before } = opts;
  let followedIds = opts.followedIds;
  if (filter === "following" && !followedIds) {
    followedIds = viewerId
      ? (await db.follow.findMany({ where: { followerId: viewerId, targetType: "USER" }, select: { followedUserId: true } }).catch(() => []))
          .map((f) => f.followedUserId)
          .filter((id): id is string => !!id)
      : [];
  }
  const followWhere = filter === "following" ? { authorId: { in: followedIds?.length ? followedIds : ["__none__"] } } : {};

  const [socialPosts, reviews] = await Promise.all([
    filter === "reviews"
      ? Promise.resolve([])
      : db.socialPost
          .findMany({
            where: { status: "PUBLISHED", author: { status: "ACTIVE" }, ...followWhere, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: FEED_PAGE + 1,
            select: {
              id: true,
              authorId: true,
              kind: true,
              caption: true,
              mediaKey: true,
              likesCount: true,
              commentsCount: true,
              createdAt: true,
              author: { select: { handle: true, displayName: true, trustBand: true } },
            },
          })
          .catch(() => []),
    filter === "media"
      ? Promise.resolve([])
      : db.review
          .findMany({
            where: { status: "PUBLISHED", ...followWhere, ...(before ? { publishedAt: { lt: new Date(before) } } : {}) },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: FEED_PAGE + 1,
            select: {
              id: true,
              rating: true,
              title: true,
              body: true,
              publishedAt: true,
              verifiedPurchaseAt: true,
              verifiedBuyer: true,
              helpfulCount: true,
              author: { select: { handle: true, displayName: true, trustBand: true } },
              media: {
                where: { status: "READY", bucket: "PUBLIC" },
                orderBy: { createdAt: "asc" },
                take: 1,
                select: { kind: true, mediumKey: true, thumbKey: true, videoKey: true },
              },
              product: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  brandName: true,
                  category: { select: { name: true } },
                  images: { where: { publishedAt: { not: null } }, orderBy: [{ isPrimary: "desc" }, { position: "asc" }], take: 1, select: { publicId: true, format: true, alt: true } },
                },
              },
            },
          })
          .catch(() => []),
  ]);

  const postIds = socialPosts.map((p) => p.id);
  const authorIds = Array.from(new Set(socialPosts.map((p) => p.authorId).filter((id) => id !== viewerId)));
  const [viewerLikes, viewerBookmarks, viewerFollows] = viewerId
    ? await Promise.all([
        postIds.length
          ? db.socialPostLike.findMany({ where: { userId: viewerId, postId: { in: postIds } }, select: { postId: true } }).catch(() => [])
          : Promise.resolve([]),
        postIds.length
          ? db.socialPostBookmark.findMany({ where: { userId: viewerId, postId: { in: postIds } }, select: { postId: true } }).catch(() => [])
          : Promise.resolve([]),
        authorIds.length
          ? db.follow.findMany({ where: { followerId: viewerId, targetType: "USER", followedUserId: { in: authorIds } }, select: { id: true, followedUserId: true } }).catch(() => [])
          : Promise.resolve([]),
      ])
    : [[], [], []];
  const likedSet = new Set(viewerLikes.map((l) => l.postId));
  const savedSet = new Set(viewerBookmarks.map((b) => b.postId));
  const followByAuthor = new Map(viewerFollows.filter((f) => f.followedUserId).map((f) => [f.followedUserId!, f.id]));

  const merged = [
    ...socialPosts.map((p) => ({ type: "POST" as const, sortAt: p.createdAt.getTime(), post: p })),
    ...reviews.map((r) => ({ type: "REVIEW" as const, sortAt: r.publishedAt ? r.publishedAt.getTime() : 0, review: r })),
  ].sort((a, b) => b.sortAt - a.sortAt);
  const items = merged.slice(0, FEED_PAGE);
  // Cursor for the next page: the oldest item shown. Present only when more items exist beyond this page.
  const nextBefore = merged.length > FEED_PAGE ? (items[items.length - 1]?.sortAt ?? null) : null;

  return { items, nextBefore, likedSet, savedSet, followByAuthor };
}

type LoadedFeed = Awaited<ReturnType<typeof loadFeed>>;

/** JSON shape of the feed for API clients (mobile app): media keys resolved to URLs, viewer state per post. */
export function feedToJson(feed: LoadedFeed, viewerId: string | null) {
  const resolver = getImageResolver();
  return {
    items: feed.items.map((item) => {
      if (item.type === "POST") {
        const p = item.post;
        return {
          type: "POST" as const,
          sortAt: item.sortAt,
          post: {
            id: p.id,
            kind: p.kind,
            caption: p.caption,
            mediaUrl: mediaUrlFor(p.mediaKey),
            likesCount: p.likesCount,
            commentsCount: p.commentsCount,
            createdAt: p.createdAt.toISOString(),
            author: { id: p.authorId, ...p.author },
            viewer: {
              liked: feed.likedSet.has(p.id),
              saved: feed.savedSet.has(p.id),
              followId: feed.followByAuthor.get(p.authorId) ?? null,
              isOwn: viewerId === p.authorId,
            },
          },
        };
      }
      const r = item.review;
      const m = r.media[0];
      const img = r.product.images[0];
      return {
        type: "REVIEW" as const,
        sortAt: item.sortAt,
        review: {
          id: r.id,
          rating: r.rating,
          title: r.title,
          body: r.body,
          publishedAt: r.publishedAt?.toISOString() ?? null,
          verified: !!(r.verifiedPurchaseAt || r.verifiedBuyer),
          helpfulCount: r.helpfulCount,
          author: r.author,
          videoUrl: m?.kind === "VIDEO" ? mediaUrlFor(m.videoKey) : null,
          photoUrl: m?.kind === "IMAGE" ? mediaUrlFor(m.mediumKey ?? m.thumbKey) : null,
          product: {
            id: r.product.id,
            slug: r.product.slug,
            name: r.product.name,
            brandName: r.product.brandName,
            categoryName: r.product.category.name,
            imageUrl: img?.publicId ? productImageUrl(img.publicId, img.format, resolver) : null,
            imageAlt: img?.alt ?? null,
          },
        },
      };
    }),
    nextBefore: feed.nextBefore,
  };
}
