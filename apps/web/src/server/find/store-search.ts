import { z } from "zod";
import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { staffAudit } from "../admin/common";
import type { Actor } from "../session";

/**
 * Store results shown inside the platform (Amazon first, Walmart only when asked). Built to spend as little as possible: no AI, one paid fetch per
 * distinct search per 24 hours, a daily credit limit, and filters that run on the cached list.
 */
export const CACHE_MS = 24 * 3600_000;
export const AMAZON_CREDITS = 5;
const SETTING = "store_search";

export interface StoreItem {
  asin: string;
  title: string;
  image: string | null;
  price: number | null;
  priceLabel: string | null;
  stars: number | null;
  reviews: number | null;
  bestSeller: boolean;
  bought: string | null;
  position: number;
  /** Product page on the store; Amazon links are built from the ASIN instead. For Walmart `asin` holds its item id. */
  url?: string;
}

const WORDS: Record<string, string> = { case: "cover", cases: "cover", covers: "cover" };

/** "iPhone 12pro max case" and "iphone 12 pro max cover" are one search (and one paid fetch). */
export function queryKey(raw: string): { key: string; term: string } {
  const term = raw.toLowerCase().replace(/(\d)(pro|max|plus|mini|ultra)\b/g, "$1 $2").replace(/[^\p{L}\p{N}.+-]+/gu, " ").trim().slice(0, 80);
  const key = [...new Set(term.split(" ").map((w) => WORDS[w] ?? w))].sort().join(" ");
  return { key, term };
}

const num = z.coerce.number().finite().nullish().catch(null);
const text = z.string().nullish().catch(null);
const raw = z.object({
  asin: z.string().regex(/^[A-Z0-9]{10}$/), name: text, title: text, image: text, price: num, price_string: text,
  stars: num, total_reviews: num, is_best_seller: z.unknown().optional(),purchase_history_message: text, position: num,
});

/** Tolerant of missing fields; rows without a valid ASIN and name are dropped. */
export function parseSearch(body: unknown): StoreItem[] {
  const rows = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  return rows.flatMap((row, i) => {
    const r = raw.safeParse(row);
    if (!r.success) return [];
    const d = r.data;
    const title = (d.name ?? d.title ?? "").trim().slice(0, 300);
    if (!title || seen.has(d.asin)) return [];
    seen.add(d.asin);
    const price = d.price && d.price > 0 ? d.price : null;
    return [{
      asin: d.asin,
      title,
      image: d.image?.startsWith("https://") ? d.image : null,
      price,
      priceLabel: d.price_string?.slice(0, 30) || (price ? `$${price.toFixed(2)}` : null),
      stars: d.stars && d.stars > 0 && d.stars <= 5 ? d.stars : null,
      reviews: d.total_reviews && d.total_reviews > 0 ? Math.round(d.total_reviews) : null,
      bestSeller: d.is_best_seller === true,
      bought: d.purchase_history_message?.slice(0, 60) || null,
      position: d.position ?? i + 1,
    }];
  });
}

const walmartRow = z.object({
  id: z.string().min(1).max(40), name: z.string(), image: text, price: num, url: z.string(),
  rating: z.object({ average_rating: num, number_of_reviews: num }).nullish().catch(null),
});

/** Walmart search answer (`items`). Rows without a name or a walmart.com link are dropped. */
export function parseWalmart(body: unknown): StoreItem[] {
  const rows = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  return rows.flatMap((row, i) => {
    const r = walmartRow.safeParse(row);
    if (!r.success) return [];
    const d = r.data;
    const title = d.name.trim().slice(0, 300);
    let url: URL;
    try {
      url = new URL(d.url, "https://www.walmart.com");
    } catch {
      return [];
    }
    if (!title || seen.has(d.id) || url.protocol !== "https:" || !/(^|\.)walmart\.com$/.test(url.hostname)) return [];
    seen.add(d.id);
    const price = d.price && d.price > 0 ? d.price : null;
    const stars = d.rating?.average_rating;
    const reviews = d.rating?.number_of_reviews;
    return [{
      asin: d.id,
      title,
      image: d.image?.startsWith("https://") ? d.image : null,
      price,
      priceLabel: price ? `$${price.toFixed(2)}` : null,
      stars: stars && stars > 0 && stars <= 5 ? stars : null,
      reviews: reviews && reviews > 0 ? Math.round(reviews) : null,
      bestSeller: false,
      bought: null,
      position: i + 1,
      url: `${url.origin}${url.pathname}`,
    }];
  });
}

export const settingsInput = z.object({ enabled: z.boolean(), dailyCredits: z.number().int().min(0).max(100_000) }).strict();
// ScraperAPI Free plan: 1000 credits a month, 5 per call. 30 a day keeps a month inside the plan; admins raise it in /admin/store-search.
const DEFAULTS = { enabled: true, dailyCredits: 30 };

export async function getStoreSettings(db: Db) {
  const row = await db.siteSetting.findUnique({ where: { key: SETTING } });
  const p = settingsInput.safeParse(row?.value);
  return p.success ? p.data : DEFAULTS;
}

export async function saveStoreSettings(db: Db, actor: Actor, value: z.infer<typeof settingsInput>) {
  await db.$transaction([
    db.siteSetting.upsert({ where: { key: SETTING }, create: { key: SETTING, value, updatedById: actor.id }, update: { value, updatedById: actor.id } }),
    db.auditLog.create({ data: staffAudit(actor, "store_search.settings", "SiteSetting", SETTING, value) }),
  ]);
  return value;
}

const today = () => systemClock.now().toISOString().slice(0, 10);
export const bump = (db: Db, field: "credits" | "fetches" | "cacheHits", by: number) =>
  db.storeUsage.upsert({ where: { day: today() }, create: { day: today(), [field]: by }, update: { [field]: { increment: by } } });

export interface SearchResult { items: StoreItem[]; fetchedAt: Date | null; unavailable?: "off" | "limit" | "error" }

export type Store = "amazon" | "walmart";
const PARSERS: Record<Store, (body: unknown) => StoreItem[]> = { amazon: parseSearch, walmart: parseWalmart };

async function fetchList(store: Store, term: string, env: Record<string, string | undefined>, fetchImpl: typeof fetch): Promise<StoreItem[] | null> {
  const key = env.SCRAPER_API_KEY?.trim();
  if (!key) return null;
  const u = new URL(`https://api.scraperapi.com/structured/${store}/search`);
  for (const [k, v] of Object.entries({ api_key: key, query: term, country_code: "us", tld: "com" })) u.searchParams.set(k, v);
  const res = await fetchImpl(u, { signal: AbortSignal.timeout(50_000) }).catch(() => null);
  if (!res?.ok) return null;
  return PARSERS[store](await res.json().catch(() => null));
}

export const fetchAmazon = (term: string, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch) => fetchList("amazon", term, env, fetchImpl);
export const fetchWalmart = (term: string, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch) => fetchList("walmart", term, env, fetchImpl);

const running = new Map<string, Promise<SearchResult>>();

/** `allow` is asked only before money is spent (per-visitor rate limit). An old cached list beats an empty page. */
export async function searchStore(db: Db, store: Store, query: string, opts: { allow: () => Promise<unknown>; fetchList?: typeof fetchAmazon }): Promise<SearchResult> {
  const { key, term } = queryKey(query);
  if (key.length < 2) return { items: [], fetchedAt: null };
  const where = { store_queryKey: { store, queryKey: key } };
  const job_key = `${store}:${key}`;
  const cached = await db.storeSearch.findUnique({ where });
  const old = cached ? { items: cached.results as unknown as StoreItem[], fetchedAt: cached.fetchedAt } : null;
  if (old && systemClock.now().getTime() - old.fetchedAt.getTime() < CACHE_MS) {
    await bump(db, "cacheHits", 1).catch(() => {});
    return old;
  }
  const fail = (unavailable: NonNullable<SearchResult["unavailable"]>): SearchResult => old ?? { items: [], fetchedAt: null, unavailable };

  const settings = await getStoreSettings(db);
  if (!settings.enabled) return fail("off");

  let job = running.get(job_key);
  if (!job) {
    job = (async (): Promise<SearchResult> => {
      try {
        await opts.allow();
      } catch {
        return fail("limit");
      }
      // Reserve first, so parallel searches cannot pass the daily limit together.
      const used = await bump(db, "credits", AMAZON_CREDITS);
      if (used.credits > settings.dailyCredits) {
        await bump(db, "credits", -AMAZON_CREDITS);
        return fail("limit");
      }
      const items = await (opts.fetchList ?? (store === "walmart" ? fetchWalmart : fetchAmazon))(term);
      if (!items?.length) {
        await bump(db, "credits", -AMAZON_CREDITS); // a failed call is not billed
        return fail("error");
      }
      const fetchedAt = systemClock.now();
      const results = items as unknown as object[];
      await db.storeSearch.upsert({ where, create: { store, queryKey: key, results, fetchedAt }, update: { results, fetchedAt } });
      await bump(db, "fetches", 1);
      return { items, fetchedAt };
    })().finally(() => running.delete(job_key));
    running.set(job_key, job);
  }
  return job;
}

export const searchAmazon = (db: Db, query: string, opts: Parameters<typeof searchStore>[3]) => searchStore(db, "amazon", query, opts);

const plain = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

/** What to search on the other store: brand + model number when the listing has one, else the first words of the title. */
export function compareTerm(p: { brand: string | null; title: string; specs: [string, string][] }): { term: string; model: string | null } {
  const model = p.specs.find(([k]) => /model\s*(number|no)|^item model/i.test(k))?.[1]?.trim() || null;
  const usable = model && plain(model).length >= 4 ? model : null;
  const words = p.title.split(/[,(|]| - /)[0]!.split(/\s+/).slice(0, 8).join(" ");
  const brand = p.brand && !words.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ` : "";
  return { term: `${brand}${words}`, model: usable };
}

/** Titles carrying the model number come first and are marked; everything else is only "similar". */
export function matchModel(items: StoreItem[], model: string | null): (StoreItem & { sameModel: boolean })[] {
  const want = model ? plain(model) : "";
  return items.map((i) => ({ ...i, sameModel: want !== "" && plain(i.title).includes(want) })).sort((a, b) => Number(b.sameModel) - Number(a.sameModel) || a.position - b.position);
}

export const SORTS = ["best", "rating", "reviews", "low", "high"] as const;
export type Sort = (typeof SORTS)[number];

/** Filters and sorting run on the cached list: free. */
export function filterItems(items: StoreItem[], f: { sort?: Sort; minStars?: number; maxPrice?: number }): StoreItem[] {
  const list = items.filter((i) => (!f.minStars || (i.stars ?? 0) >= f.minStars) && (!f.maxPrice || (i.price !== null && i.price <= f.maxPrice)));
  const by: Record<Sort, (a: StoreItem, b: StoreItem) => number> = {
    best: (a, b) => Number(b.bestSeller) - Number(a.bestSeller) || a.position - b.position,
    rating: (a, b) => (b.stars ?? 0) - (a.stars ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0),
    reviews: (a, b) => (b.reviews ?? 0) - (a.reviews ?? 0),
    low: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
    high: (a, b) => (b.price ?? -1) - (a.price ?? -1),
  };
  return list.sort(by[f.sort ?? "best"]);
}

export async function usageReport(db: Db) {
  const days = await db.storeUsage.findMany({ orderBy: { day: "desc" }, take: 14 });
  return { settings: await getStoreSettings(db), today: days.find((d) => d.day === today()) ?? { day: today(), credits: 0, fetches: 0, cacheHits: 0 }, days };
}
