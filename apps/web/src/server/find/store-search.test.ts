import { describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import { filterItems, parseSearch, queryKey, searchAmazon, type StoreItem } from "./store-search";

const row = (asin: string, extra: object = {}) => ({ asin, name: `Item ${asin}`, image: "https://m.media-amazon.com/i.jpg", price: 10, stars: 4.5, total_reviews: 20, position: 1, ...extra });
const items = parseSearch({ results: [row("B000000001"), row("B000000002", { price: 5, stars: 3, position: 2 }), row("bad")] });

function fakeDb(opts: { cached?: StoreItem[]; age?: number; limit?: number } = {}) {
  const usage = { credits: 0, fetches: 0, cacheHits: 0 };
  const upsert = vi.fn<(a: unknown) => Promise<unknown>>(async () => ({}));
  const db = {
    storeSearch: { findUnique: async () => (opts.cached ? { results: opts.cached, fetchedAt: new Date(Date.now() - (opts.age ?? 0)) } : null), upsert },
    storeUsage: {
      upsert: async ({ create, update }: { create: Record<string, number>; update: Record<string, { increment: number }> }) => {
        for (const [f, v] of Object.entries(update)) usage[f as keyof typeof usage] += v.increment;
        void create;
        return { ...usage };
      },
    },
    siteSetting: { findUnique: async () => ({ value: { enabled: true, dailyCredits: opts.limit ?? 100 } }) },
  } as unknown as Db;
  return { db, usage, upsert };
}
const allow = async () => {};

describe("store search", () => {
  it("treats close spellings as one search", () => {
    expect(queryKey("iPhone 12pro Max case!").key).toBe(queryKey("iphone 12 pro max cover").key);
  });
  it("parses rows and filters for free", () => {
    expect(items.map((i) => i.asin)).toEqual(["B000000001", "B000000002"]);
    expect(filterItems(items, { sort: "low" }).map((i) => i.price)).toEqual([5, 10]);
    expect(filterItems(items, { minStars: 4 }).map((i) => i.asin)).toEqual(["B000000001"]);
  });
  it("serves a fresh cache without paying", async () => {
    const { db, usage } = fakeDb({ cached: items });
    const fetchList = vi.fn<(t: string) => Promise<StoreItem[]>>(async () => []);
    expect((await searchAmazon(db, "tv", { allow, fetchList })).items).toHaveLength(2);
    expect(fetchList).not.toHaveBeenCalled();
    expect(usage).toMatchObject({ credits: 0, cacheHits: 1 });
  });
  it("pays once, and stops at the daily limit", async () => {
    const ok = fakeDb();
    await searchAmazon(ok.db, "kettle", { allow, fetchList: async () => items });
    expect(ok.usage).toMatchObject({ credits: 5, fetches: 1 });
    expect(ok.upsert).toHaveBeenCalledOnce();

    const full = fakeDb({ limit: 0 });
    const fetchList = vi.fn<(t: string) => Promise<StoreItem[]>>(async () => items);
    expect(await searchAmazon(full.db, "lamp", { allow, fetchList })).toMatchObject({ unavailable: "limit" });
    expect(fetchList).not.toHaveBeenCalled();
    expect(full.usage.credits).toBe(0);
  });
  it("falls back to the old list and refunds a failed call", async () => {
    const { db, usage } = fakeDb({ cached: items, age: 48 * 3600_000 });
    expect((await searchAmazon(db, "desk", { allow, fetchList: async () => null })).items).toHaveLength(2);
    expect(usage.credits).toBe(0);
  });
});
