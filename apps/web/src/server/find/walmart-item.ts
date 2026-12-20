import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { buildBuyerInsight } from "../product-import/insight";
import type { StoreProduct } from "./item";
import { queryKey, type Store, type StoreItem } from "./store-search";

export const isStoreId = (v: string) => /^[A-Za-z0-9]{6,20}$/.test(v);

/** The row the visitor clicked, from the cached search list: costs nothing. */
export async function findCachedItem(db: Db, store: Store, q: string, id: string): Promise<StoreItem | null> {
  const { key } = queryKey(q);
  if (key.length < 2) return null;
  const row = await db.storeSearch.findUnique({ where: { store_queryKey: { store, queryKey: key } } });
  return (row?.results as unknown as StoreItem[] | undefined)?.find((i) => i.asin === id) ?? null;
}

const clean = (v: unknown) => (typeof v === "string" ? v.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim() : "");

/**
 * Walmart product photos and description. Rating and review count come from the search row, because the product answer
 * returns them empty.
 */
export async function fetchWalmartItem(id: string, card: StoreItem | null, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): Promise<StoreProduct | null> {
  const key = env.SCRAPER_API_KEY?.trim();
  if (!key) return null;
  const u = new URL("https://api.scraperapi.com/structured/walmart/product");
  for (const [k, v] of Object.entries({ api_key: key, product_id: id, country_code: "us", tld: "com" })) u.searchParams.set(k, v);
  const res = await fetchImpl(u, { signal: AbortSignal.timeout(50_000) }).catch(() => null);
  if (!res?.ok) return null;
  const d = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const title = clean(d?.product_name).slice(0, 300) || card?.title || "";
  if (!d || !title) return null;
  const images = (Array.isArray(d.images) ? d.images : []).filter((x): x is string => typeof x === "string" && x.startsWith("https://")).slice(0, 6);
  const description = clean(d.product_short_description).slice(0, 2000) || null;
  const brand = clean(d.brand).slice(0, 80) || null;
  const priceLabel = typeof d.price === "number" && d.price > 0 ? `$${d.price.toFixed(2)}` : card?.priceLabel ?? null;
  const rating = card?.stars ?? null;
  const ratingCount = card?.reviews ?? null;
  const insight = await buildBuyerInsight(
    { title, rating, reviewCount: ratingCount, histogram: null, reviews: [], bulletPoints: [], description, specs: brand ? { Brand: brand } : {}, priceLabel } as unknown as Parameters<typeof buildBuyerInsight>[0],
    { geminiAllowed: true, now: systemClock.now(), env },
  );
  if (insight) insight.summary = insight.summary.replaceAll("Amazon", "Walmart");
  return { asin: id, title, brand, priceLabel, bullets: [], description, specs: [], images: images.length ? images : card?.image ? [card.image] : [], rating, ratingCount, histogram: null, insight };
}
