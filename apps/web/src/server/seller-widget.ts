import type { Db } from "./db";

/**
 * Public store-level numbers for the embeddable widgets and the business page JSON-LD: rating over all live products and the
 * latest published reviews (newest first, never filtered by rating). Null for an unknown or closed business.
 */
export async function sellerWidgetData(db: Db, slug: string, take = 6) {
  const seller = await db.seller.findUnique({ where: { slug }, select: { id: true, name: true, slug: true, status: true, verifiedDomain: true, closedAt: true } });
  if (!seller || seller.closedAt || seller.status === "CLOSED") return null;
  const products = await db.product.findMany({ where: { sellerId: seller.id, status: "ACTIVE" }, select: { ratingAverage: true, ratingCount: true } });
  const ratingCount = products.reduce((n, p) => n + p.ratingCount, 0);
  const avg = ratingCount ? products.reduce((n, p) => n + Number(p.ratingAverage) * p.ratingCount, 0) / ratingCount : null;
  const reviews = await db.review.findMany({
    where: { status: "PUBLISHED", product: { sellerId: seller.id, status: "ACTIVE" } },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take,
    select: { id: true, rating: true, title: true, body: true, publishedAt: true, verifiedPurchaseAt: true, invited: true, author: { select: { displayName: true } }, product: { select: { name: true, slug: true } } },
  });
  return {
    seller: { name: seller.name, slug: seller.slug, verified: seller.status === "VERIFIED" && !!seller.verifiedDomain },
    rating: avg === null ? null : Math.round(avg * 10) / 10,
    ratingCount,
    reviews,
  };
}

/** schema.org Organization with the aggregate rating from this independent review site (business page). Null without ratings. */
export function sellerJsonLd(d: { seller: { name: string }; rating: number | null; ratingCount: number }, url: string, website?: string | null) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: d.seller.name,
    url: website || url,
    ...(d.rating !== null && d.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: d.rating, reviewCount: d.ratingCount, bestRating: 5, worstRating: 1 } } : {}),
  };
}
