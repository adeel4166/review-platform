import { everyWord, searchTerms } from "./search-terms";
import { summaryEnabled, systemClock, type ImageUrlResolver } from "@rp/core";
import type { Db } from "./db";
import { loadProductImages } from "./product-images";
import { HttpError } from "./http";
import { publicPrice } from "./pricing";
import { storeName } from "./store-name";
import { publicExternal, withPlatformReviews } from "./product-import/insight";
import type { z } from "zod";
import type { productListQuery } from "./validation";

const productSelect = {
  id: true, slug: true, name: true, brandName: true, description: true, specs: true,
  ratingAverage: true, ratingCount: true, reviewCount: true, ratingHistogram: true, verifiedRatingAverage: true, verifiedRatingCount: true, createdAt: true,
  priceLabel: true, purchaseUrl: true,
  externalRating: true, externalRatingCount: true,
  externalSource: true, externalUrl: true, externalHistogram: true, externalInsight: true, externalFetchedAt: true,
  category: { select: { id: true, slug: true, name: true } },
} as const;

/** The Amazon rating saved at import, shown on cards (labelled) until the product has its own reviews. */
const amazonRating = (rating: unknown, count: number | null) => (rating === null || rating === undefined ? null : { rating: Number(rating), count: count ?? 0 });

type CardRow = Parameters<typeof publicExternal>[0] & { purchaseUrl: string | null; priceLabel: string | null; ratingAverage: unknown; ratingCount: number };

/** A list row as cards need it. The imported insight itself stays on the server; only its blended score goes out. */
function toCard<R extends CardRow>(row: R) {
  const { purchaseUrl, externalSource, externalUrl, externalRating, externalRatingCount, externalHistogram, externalInsight, externalFetchedAt, ...rest } = row;
  const external = withPlatformReviews(
    publicExternal({ externalSource, externalUrl, externalRating, externalRatingCount, externalHistogram, externalInsight, externalFetchedAt }),
    rest.ratingAverage === null ? null : Number(rest.ratingAverage), rest.ratingCount,
  );
  return { ...rest, amazon: amazonRating(externalRating, externalRatingCount), verdictScore: external?.insight?.score ?? null, priceLabel: publicPrice({ priceLabel: rest.priceLabel, purchaseUrl }), store: storeName(purchaseUrl) };
}

/** Only ACTIVE products are public. */
export async function listProducts(db: Db, q: z.infer<typeof productListQuery>, images: ImageUrlResolver = {}) {
  const where = {
    status: "ACTIVE" as const,
    ...(q.category ? { category: { slug: q.category } } : {}),
    // QA: every word must match the name, brand or category ("hp laptop", "devenum"); LIKE wildcards escaped.
    ...(q.q ? everyWord(searchTerms(q.q).words, (w) => [{ name: { contains: w } }, { brandName: { contains: w } }, { category: { name: { contains: w } } }, { seller: { name: { contains: w } } }]) : {}),
    // QA C5: the "Verified" chip shows only products listed by a verified business.
    ...(q.verified ? { seller: { status: "VERIFIED" as const } } : {}),
  };
  const [items, total] = await Promise.all([
    db.product.findMany({
      where, select: productSelect,
      orderBy: q.sort === "top" ? [{ ratingAverage: "desc" as const }, { ratingCount: "desc" as const }, { id: "asc" as const }]
        : q.sort === "reviews" ? [{ reviewCount: "desc" as const }, { createdAt: "desc" as const }, { id: "asc" as const }]
        : [{ createdAt: "desc" as const }, { id: "asc" as const }],
      skip: (q.page - 1) * q.pageSize, take: q.pageSize,
    }),
    db.product.count({ where }),
  ]);
  // One batched lookup for every card: `primaryImage` is null until an image is approved and published (the UI shows its placeholder).
  const imgs = await loadProductImages(db, items.map((i) => i.id), images);
  return { items: items.map(toCard).map((i) => ({ ...i, primaryImage: imgs.get(i.id)?.primaryImage ?? null, gallery: imgs.get(i.id)?.gallery ?? [] })), page: q.page, pageSize: q.pageSize, total };
}

/** Accepts either the product id or its slug. `external` = Amazon rating + AI buyer verdict (server-set, read-only). */
export async function getProduct(db: Db, idOrSlug: string, images: ImageUrlResolver = {}) {
  const p = await db.product.findFirst({
    where: { status: "ACTIVE", OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { ...productSelect, gtin: true, mpn: true, externalSource: true, externalUrl: true, externalRating: true, externalRatingCount: true, externalHistogram: true, externalInsight: true, externalFetchedAt: true },
  });
  if (!p) throw new HttpError(404, "not_found", "Product not found");
  const imgs = (await loadProductImages(db, [p.id], images)).get(p.id);
  const { purchaseUrl, externalSource, externalUrl, externalRating, externalRatingCount, externalHistogram, externalInsight, externalFetchedAt, ...rest } = p;
  const external = withPlatformReviews(
    publicExternal({ externalSource, externalUrl, externalRating, externalRatingCount, externalHistogram, externalInsight, externalFetchedAt }),
    p.ratingAverage === null ? null : Number(p.ratingAverage), p.ratingCount,
  );
  return { ...rest, external, priceLabel: publicPrice({ priceLabel: p.priceLabel, purchaseUrl }), primaryImage: imgs?.primaryImage ?? null, gallery: imgs?.gallery ?? [], aiSummary: await loadAiSummary(db, p.id) };
}

/** V3-06: only a READY summary is public, and only while the feature flag is on. Always labelled `aiGenerated: true`; no reviewer data is stored in it. */
export async function loadAiSummary(db: Db, productId: string, language = "en", env: Record<string, string | undefined> = process.env) {
  if (!summaryEnabled(env)) return null;
  const s = await db.productReviewSummary.findFirst({ where: { productId, language, status: "READY" }, select: { pros: true, cons: true, summary: true, sourceReviewCount: true, model: true, generatedAt: true } });
  if (!s) return null;
  return { aiGenerated: true as const, pros: s.pros as string[], cons: s.cons as string[], overview: s.summary, sourceReviewCount: s.sourceReviewCount, model: s.model, generatedAt: s.generatedAt };
}

/** Live products shown in the labelled "Sponsored" row (max 2, never mixed into the ranked list). */
export function sponsoredProductsWhere(now = systemClock.now(), categorySlug?: string) {
  return { status: "ACTIVE" as const, sponsoredUntil: { gt: now }, seller: { status: "VERIFIED" as const }, ...(categorySlug ? { category: { slug: categorySlug } } : {}) };
}

/** Up to two paid placements for the "Sponsored" row (live products of verified businesses with an active sponsorship). */
export async function listSponsored(db: Db, categorySlug: string | undefined, images: ImageUrlResolver = {}) {
  const items = await db.product.findMany({ where: sponsoredProductsWhere(undefined, categorySlug), select: productSelect, orderBy: { sponsoredUntil: "desc" }, take: 2 });
  const imgs = await loadProductImages(db, items.map((i) => i.id), images);
  return items.map(toCard).map((i) => ({ ...i, primaryImage: imgs.get(i.id)?.primaryImage ?? null, gallery: imgs.get(i.id)?.gallery ?? [] }));
}
