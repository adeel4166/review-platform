import type { Db } from "./db";
import { mediaUrlFor } from "./feed";
import { getHomeStats, listCategoryCounts } from "./home-stats";
import { listProducts } from "./products";
import { getImageResolver } from "./storage";
import { cached } from "./ttl-cache";

/** Up to 5 recent active creators the viewer does not follow yet (web home sidebar and `GET /api/home`). */
export async function listSuggestedCreators(db: Db, viewerId: string, followedIds: string[]) {
  return db.user
    .findMany({
      where: { status: "ACTIVE", id: { notIn: [viewerId, ...followedIds] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, handle: true, displayName: true, avatarKey: true, _count: { select: { socialPosts: true, reviews: true } } },
    })
    .catch(() => []);
}

/** Discovery data for the app home screen: topic chips, trending products, site stats, and (signed in) suggested creators. */
export async function loadHome(db: Db, viewerId: string | null) {
  const [categories, trending, stats] = await Promise.all([
    cached("home:categories", 60_000, () => listCategoryCounts(db, 8)),
    cached("home:trending", 60_000, () => listProducts(db, { page: 1, pageSize: 4, sort: "top" }, getImageResolver())).catch(() => ({ items: [] })),
    cached("home:stats", 60_000, () => getHomeStats(db)),
  ]);
  let suggestedCreators: Awaited<ReturnType<typeof listSuggestedCreators>> = [];
  if (viewerId) {
    const follows = await db.follow.findMany({ where: { followerId: viewerId, targetType: "USER" }, select: { followedUserId: true } }).catch(() => []);
    suggestedCreators = await listSuggestedCreators(db, viewerId, follows.map((f) => f.followedUserId).filter((id): id is string => !!id));
  }
  return {
    categories,
    trending: trending.items,
    stats,
    suggestedCreators: suggestedCreators.map((c) => ({ id: c.id, handle: c.handle, displayName: c.displayName, avatarUrl: mediaUrlFor(c.avatarKey), postsCount: c._count.socialPosts, reviewsCount: c._count.reviews })),
  };
}
