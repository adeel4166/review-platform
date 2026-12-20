import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { scrapeAmazonProduct } from "../product-import/scraper";
import { buildBuyerInsight, validHistogram, type BuyerInsight, type StarHistogram } from "../product-import/insight";
import { AMAZON_CREDITS, bump, getStoreSettings } from "./store-search";

/**
 * One Amazon product shown inside the platform. Paid once per product per 30 days (one fetch, at most one AI call), then
 * served from the cache to everyone. Amazon review text is read for the verdict only and never stored.
 */
export const ITEM_CACHE_MS = 30 * 24 * 3600_000;
export const isAsin = (v: string) => /^[A-Z0-9]{10}$/.test(v);

export interface StoreProduct {
  asin: string;
  title: string;
  brand: string | null;
  priceLabel: string | null;
  bullets: string[];
  description: string | null;
  specs: [string, string][];
  images: string[];
  rating: number | null;
  ratingCount: number | null;
  histogram: StarHistogram | null;
  insight: BuyerInsight | null;
}

export type ItemResult = { item: StoreProduct; fetchedAt: Date } | { item: null; unavailable: "off" | "limit" | "error" };

export async function fetchItem(asin: string, env: Record<string, string | undefined> = process.env): Promise<StoreProduct | null> {
  if (!env.SCRAPER_API_KEY?.trim()) return null;
  const p = await scrapeAmazonProduct(asin, "US", env).then((r) => r.data).catch(() => null);
  if (!p) return null;
  const insight = await buildBuyerInsight(p, { geminiAllowed: true, now: systemClock.now(), env });
  return {
    asin,
    title: p.title,
    brand: p.brand,
    priceLabel: p.priceLabel,
    bullets: p.bulletPoints.slice(0, 8),
    description: p.description,
    specs: Object.entries(p.specs).slice(0, 20),
    images: p.images.slice(0, 6),
    rating: p.rating,
    ratingCount: p.reviewCount,
    histogram: validHistogram(p.histogram, p.rating),
    insight,
  };
}

const running = new Map<string, Promise<ItemResult>>();

/** `allow` is asked only before money is spent. An old copy beats an empty page. */
export async function getStoreProduct(db: Db, asin: string, opts: { allow: () => Promise<unknown>; fetcher?: typeof fetchItem; store?: "az-item2" | "wm-item" }): Promise<ItemResult> {
  const store = opts.store ?? "az-item2";
  const where = { store_queryKey: { store, queryKey: asin } };
  const cached = await db.storeSearch.findUnique({ where });
  const old = cached ? { item: cached.results as unknown as StoreProduct, fetchedAt: cached.fetchedAt } : null;
  if (old && systemClock.now().getTime() - old.fetchedAt.getTime() < ITEM_CACHE_MS) {
    await bump(db, "cacheHits", 1).catch(() => {});
    return old;
  }
  const fail = (unavailable: "off" | "limit" | "error"): ItemResult => old ?? { item: null, unavailable };

  const settings = await getStoreSettings(db);
  if (!settings.enabled) return fail("off");

  let job = running.get(asin);
  if (!job) {
    job = (async (): Promise<ItemResult> => {
      try {
        await opts.allow();
      } catch {
        return fail("limit");
      }
      // Reserve first, so parallel visitors cannot pass the daily limit together.
      const used = await bump(db, "credits", AMAZON_CREDITS);
      const item = used.credits > settings.dailyCredits ? undefined : await (opts.fetcher ?? fetchItem)(asin);
      if (!item) {
        await bump(db, "credits", -AMAZON_CREDITS);
        return fail(item === undefined ? "limit" : "error");
      }
      const fetchedAt = systemClock.now();
      const results = item as unknown as object;
      await db.storeSearch.upsert({ where, create: { store, queryKey: asin, results, fetchedAt }, update: { results, fetchedAt } });
      await bump(db, "fetches", 1);
      return { item, fetchedAt };
    })().finally(() => running.delete(asin));
    running.set(asin, job);
  }
  return job;
}
