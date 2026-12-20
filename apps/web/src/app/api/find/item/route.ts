import { systemClock } from "@rp/core";
import { db } from "@/server/db";
import { handle, HttpError, json } from "@/server/http";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { withAffiliateTag } from "@/server/pricing";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { withPlatformReviews } from "@/server/product-import/insight";
import { getStoreProduct, isAsin } from "@/server/find/item";
import { compareTerm, matchModel, searchStore } from "@/server/find/store-search";
import { fetchWalmartItem, findCachedItem, isStoreId } from "@/server/find/walmart-item";

/**
 * One store product for the app (public): the data of the web pages /find/[asin] and /find/walmart/[id].
 * `?store=amazon&id=<ASIN>[&compare=walmart]` or `?store=walmart&id=<id>&q=<search words>`.
 */
export async function GET(req: Request) {
  return handle(async () => {
    const url = new URL(req.url);
    const store = url.searchParams.get("store") === "walmart" ? "walmart" : "amazon";
    const id = url.searchParams.get("id") ?? "";
    const q = (url.searchParams.get("q") ?? "").slice(0, 100);
    if (store === "amazon" ? !isAsin(id) : !isStoreId(id)) throw new HttpError(400, "validation_error", "Unknown product id.");
    const allow = () => limitStoreSearch(hashIp(ipOf(req)));
    const tags = await effectiveAffiliateTags(db).catch(() => new Map<string, string>());

    if (store === "walmart") {
      const card = await findCachedItem(db, "walmart", q, id).catch(() => null);
      const result = await getStoreProduct(db, id, { store: "wm-item", fetcher: (x) => fetchWalmartItem(x, card), allow }).catch(() => ({ item: null, unavailable: "error" as const }));
      const p = result.item ?? (card ? { title: card.title, brand: null, priceLabel: card.priceLabel, description: null, images: card.image ? [card.image] : [], rating: card.stars, ratingCount: card.reviews, insight: null, bullets: [], specs: [] } : null);
      if (!p) return json({ store, item: null, unavailable: "unavailable" in result ? result.unavailable : "error" });
      const buyUrl = card?.url ?? `https://www.walmart.com/ip/${encodeURIComponent(id)}`;
      const verdict = p.insight && result.item
        ? { source: "walmart.com", url: buyUrl, rating: p.rating, ratingCount: p.ratingCount, histogram: null, insight: p.insight, fetchedAt: result.fetchedAt.toISOString() }
        : null;
      return json({ store, item: { id, title: p.title, brand: p.brand, priceLabel: p.priceLabel, description: p.description, images: p.images, rating: p.rating, ratingCount: p.ratingCount, bullets: [], specs: [] }, buyUrl, verdict, ours: null, fetchedAt: result.item ? result.fetchedAt.toISOString() : null });
    }

    const result = await getStoreProduct(db, id, { allow }).catch(() => ({ item: null, unavailable: "error" as const }));
    if (!result.item) return json({ store, item: null, unavailable: result.unavailable });
    const p = result.item;
    const ours = await db.product.findFirst({ where: { status: "ACTIVE", purchaseUrl: { contains: id } }, select: { slug: true, ratingAverage: true, ratingCount: true } }).catch(() => null);
    const buyUrl = withAffiliateTag(`https://www.amazon.com/dp/${id}`, tags);
    const verdict = withPlatformReviews(
      { source: "amazon.com", url: buyUrl, rating: p.rating, ratingCount: p.ratingCount, histogram: p.histogram, insight: p.insight, fetchedAt: result.fetchedAt.toISOString() },
      ours?.ratingAverage == null ? null : Number(ours.ratingAverage), ours?.ratingCount ?? 0,
    );
    let walmart: unknown = undefined;
    if (url.searchParams.get("compare") === "walmart") {
      const { term, model } = compareTerm(p);
      const found = await searchStore(db, "walmart", term, { allow }).catch(() => ({ items: [], fetchedAt: null, unavailable: "error" as const }));
      walmart = { unavailable: "unavailable" in found && found.unavailable ? found.unavailable : null, items: matchModel(found.items, model).slice(0, 4) };
    }
    const days = Math.floor((systemClock.now().getTime() - result.fetchedAt.getTime()) / 86_400_000);
    return json({
      store, item: { id, title: p.title, brand: p.brand, priceLabel: p.priceLabel, description: p.description, images: p.images, rating: p.rating, ratingCount: p.ratingCount, bullets: p.bullets, specs: p.specs },
      buyUrl, verdict, ours: ours ? { slug: ours.slug } : null, fetchedAt: result.fetchedAt.toISOString(), ageDays: days, walmart,
    });
  });
}