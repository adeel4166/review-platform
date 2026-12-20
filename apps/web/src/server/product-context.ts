import type { Db } from "./db";
import { hasAffiliateTag, isAmazonLink, publicPrice } from "./pricing";
import { effectiveAffiliateTags } from "./admin/affiliate";

/**
 * What the web product page loads next to `getProduct` (seller, buy link, price) plus whether the viewer may write a review.
 * `GET /api/products/[id]/context`. Null when the product is missing or not ACTIVE.
 */
export async function loadProductContext(db: Db, productId: string, viewerId: string | null) {
  const meta = await db.product.findFirst({
    where: { id: productId, status: "ACTIVE" },
    select: { id: true, purchaseUrl: true, storePlatform: true, priceLabel: true, priceUpdatedAt: true, sellerId: true, createdById: true, seller: { select: { name: true, slug: true } } },
  });
  if (!meta) return null;

  const [existing, member, pending] = viewerId
    ? await Promise.all([
        db.review.findFirst({ where: { productId: meta.id, authorId: viewerId }, select: { id: true } }),
        meta.sellerId ? db.sellerMember.findFirst({ where: { sellerId: meta.sellerId, userId: viewerId }, select: { userId: true } }) : null,
        db.review.findFirst({ where: { productId: meta.id, authorId: viewerId, status: "PENDING" }, select: { id: true, rating: true, title: true, body: true } }),
      ])
    : [null, null, null];
  // One review per person, and never from the business that sells the product or whoever listed it (the review API enforces both).
  const isInsider = !!member || (!!viewerId && meta.createdById === viewerId);

  return {
    seller: meta.seller ? { name: meta.seller.name, slug: meta.seller.slug } : null,
    storePlatform: meta.storePlatform,
    price: { label: publicPrice({ priceLabel: meta.priceLabel, purchaseUrl: meta.purchaseUrl }), updatedAt: meta.priceUpdatedAt?.toISOString() ?? null },
    buy: meta.purchaseUrl ? { path: `/api/products/${meta.id}/go`, isAmazon: isAmazonLink(meta.purchaseUrl), affiliate: hasAffiliateTag(meta.purchaseUrl, await effectiveAffiliateTags(db)) } : null,
    viewer: { signedIn: !!viewerId, canReview: !!viewerId && !existing && !isInsider, existingReviewId: existing?.id ?? null, pendingReview: pending },
  };
}
