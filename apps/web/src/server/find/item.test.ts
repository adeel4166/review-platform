import { describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import { getStoreProduct, isAsin, type StoreProduct } from "./item";

const item = { asin: "B000000001", title: "Vacuum" } as StoreProduct;

function fakeDb(opts: { cached?: boolean; limit?: number } = {}) {
  const usage: Record<string, number> = { credits: 0, fetches: 0, cacheHits: 0 };
  const upsert = vi.fn<(a: unknown) => Promise<unknown>>(async () => ({}));
  const db = {
    storeSearch: { findUnique: async () => (opts.cached ? { results: item, fetchedAt: new Date() } : null), upsert },
    storeUsage: {
      upsert: async ({ update }: { update: Record<string, { increment: number }> }) => {
        for (const [f, v] of Object.entries(update)) usage[f] = usage[f]! + v.increment;
        return { ...usage };
      },
    },
    siteSetting: { findUnique: async () => ({ value: { enabled: true, dailyCredits: opts.limit ?? 100 } }) },
  } as unknown as Db;
  return { db, usage, upsert };
}
const allow = async () => {};
const fetcher = () => vi.fn<(a: string) => Promise<StoreProduct | null>>(async () => item);

describe("store product", () => {
  it("accepts only real ASIN shapes", () => {
    expect(isAsin("B000000001")).toBe(true);
    expect(isAsin("../etc")).toBe(false);
  });
  it("serves the cache without paying", async () => {
    const { db, usage } = fakeDb({ cached: true });
    const f = fetcher();
    expect((await getStoreProduct(db, "B000000001", { allow, fetcher: f })).item?.title).toBe("Vacuum");
    expect(f).not.toHaveBeenCalled();
    expect(usage).toMatchObject({ credits: 0, cacheHits: 1 });
  });
  it("pays once and stores the copy", async () => {
    const { db, usage, upsert } = fakeDb();
    await getStoreProduct(db, "B000000002", { allow, fetcher: fetcher() });
    expect(usage).toMatchObject({ credits: 5, fetches: 1 });
    expect(upsert).toHaveBeenCalledOnce();
  });
  it("does not fetch past the daily limit or bill a failure", async () => {
    const full = fakeDb({ limit: 0 });
    const f = fetcher();
    expect(await getStoreProduct(full.db, "B000000003", { allow, fetcher: f })).toMatchObject({ unavailable: "limit" });
    expect(f).not.toHaveBeenCalled();
    const bad = fakeDb();
    expect(await getStoreProduct(bad.db, "B000000004", { allow, fetcher: async () => null })).toMatchObject({ unavailable: "error" });
    expect(bad.usage.credits).toBe(0);
  });
});
