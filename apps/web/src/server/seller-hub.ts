import { addMs, productImageUrl, systemClock } from "@rp/core";
import type { Db } from "./db";
import { effectivePlan, sellerAnalytics } from "./business-plans";
import { getImportSettings } from "./product-import/settings";
import { getSellerDashboard } from "./seller-views";
import type { Actor } from "./session";
import { sellerResponseStats } from "./seller-inbox";

type ImageResolver = Parameters<typeof productImageUrl>[2];

/** Products, review inbox and KPIs of one seller (web `/seller/[id]` and `GET /api/sellers/[sellerId]`). Callers must already have authorised the viewer. */
export async function loadSellerHubData(db: Db, sellerId: string, resolver: ImageResolver) {
  const [rows, reviews, importSettings] = await Promise.all([
    db.product.findMany({
      where: { sellerId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        status: true,
        ratingAverage: true,
        reviewCount: true,
        purchaseUrl: true,
        storePlatform: true,
        priceLabel: true,
        outboundClicks: true,
        createdAt: true,
        category: { select: { name: true } },
        images: { where: { publishedAt: { not: null } }, orderBy: [{ isPrimary: "desc" }, { position: "asc" }], take: 1, select: { publicId: true, format: true } },
      },
    }),
    db.review.findMany({
      where: { product: { sellerId }, status: "PUBLISHED" },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: 30,
      select: {
        id: true,
        rating: true,
        title: true,
        body: true,
        publishedAt: true,
        verifiedPurchaseAt: true,
        author: { select: { handle: true, displayName: true } },
        product: { select: { slug: true, name: true } },
      },
    }),
    // Not yet migrated / DB hiccup: hide the import box instead of failing the whole dashboard.
    getImportSettings(db).catch(() => null),
  ]);

  const totalClicks = rows.reduce((sum, p) => sum + p.outboundClicks, 0);
  const totalReviews = rows.reduce((sum, p) => sum + p.reviewCount, 0);
  const avgRating = totalReviews > 0 ? rows.reduce((sum, p) => sum + Number(p.ratingAverage) * p.reviewCount, 0) / totalReviews : 0;

  return {
    products: rows.map((p) => {
      const img = p.images[0];
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        description: p.description,
        categoryName: p.category.name,
        status: p.status,
        ratingAverage: Number(p.ratingAverage ?? 0),
        reviewCount: p.reviewCount,
        purchaseUrl: p.purchaseUrl,
        storePlatform: p.storePlatform,
        priceLabel: p.priceLabel,
        outboundClicks: p.outboundClicks,
        thumbUrl: img?.publicId ? productImageUrl(img.publicId, img.format, resolver) : null,
        createdAt: p.createdAt.toISOString(),
      };
    }),
    reviews,
    kpis: { products: rows.length, clicks: totalClicks, reviews: totalReviews, averageRating: avgRating > 0 ? Math.round(avgRating * 10) / 10 : null },
    starCounts: [5, 4, 3, 2, 1].map((star) => ({ star, count: reviews.filter((r) => r.rating === star).length })),
    amazonImport: importSettings?.enabled ?? false,
  };
}

/** `GET /api/sellers/[sellerId]`: the business hub for a member of the seller (or staff). Null for everyone else (non-members cannot tell it exists). */
export async function loadSellerHub(db: Db, actor: Actor, sellerId: string, resolver: ImageResolver) {
  const d = await getSellerDashboard(db, actor, sellerId);
  if (!d) return null;
  const data = await loadSellerHubData(db, sellerId, resolver);
  const { seller } = d;
  return {
    seller: { id: seller.id, slug: seller.slug, name: seller.name, status: seller.status, verifiedDomain: seller.verifiedDomain, verified: seller.status === "VERIFIED" && !!seller.verifiedDomain },
    role: d.role,
    canManage: d.canManage,
    canRemove: d.canRemove,
    openClaim: d.claims.some((c) => c.status === "PENDING" || c.status === "CONTESTED"),
    members: d.members,
    invitations: d.invitations,
    ...data,
  };
}

/** `GET /api/sellers/[sellerId]/analytics`: totals for every plan; 30-day trend and per-product numbers (`daily`, `perProduct`) only on Pro. */
export async function loadSellerAnalytics(db: Db, actor: Actor, sellerId: string) {
  const d = await getSellerDashboard(db, actor, sellerId);
  if (!d) return null;
  const row = await db.seller.findUnique({ where: { id: sellerId }, select: { plan: true, planUntil: true, planRequestedAt: true } });
  const plan = row ? effectivePlan(row) : "FREE";
  const since30 = addMs(systemClock.now(), -30 * 24 * 60 * 60 * 1000);
  const [a, response, requests30, requestReviews30] = await Promise.all([
    sellerAnalytics(db, sellerId, plan),
    sellerResponseStats(db, sellerId),
    db.reviewRequest.count({ where: { sellerId, createdAt: { gte: since30 } } }),
    db.reviewRequest.count({ where: { sellerId, createdAt: { gte: since30 }, reviewedAt: { not: null } } }),
  ]);
  return {
    seller: { id: d.seller.id, name: d.seller.name },
    planUntil: row?.planUntil?.toISOString() ?? null,
    planRequested: !!row?.planRequestedAt,
    isOwner: d.members.some((m) => m.userId === actor.id && m.role === "OWNER"),
    response,
    requests: { last30: requests30, reviews30: requestReviews30, conversion: requests30 ? Math.round((requestReviews30 / requests30) * 100) : null },
    ...a,
  };
}
