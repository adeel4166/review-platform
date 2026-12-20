import { describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import { categoryFromUrl, fetchListPage, listUrl, parseListPage } from "./amazon-list";
import { refreshPage } from "./service";

const card = (asin: string, rank: number, extra = "") =>
  `<div id="gridItemRoot"><span class="zg-bdg-text">#${rank}</span><div data-asin="${asin}"><a href="/x/dp/${asin}"><img alt="Item ${asin}" src="https://m.media-amazon.com/i.jpg"></a>${extra}</div></div>`;

describe("amazon list", () => {
  it("builds list urls and reads cards", () => {
    expect(listUrl("kitchen", "BEST", 2)).toBe("https://www.amazon.com/gp/bestsellers/kitchen?pg=2");
    const html = card("B000000001", 1, '<i><span class="a-icon-alt">4.6 out of 5 stars</span></i><span class="_p13n-sc-price_x">$19.99</span>') + card("B000000002", 2) + card("B000000001", 3);
    expect(parseListPage(html, 1)).toEqual([
      { externalId: "B000000001", title: "Item B000000001", price: "$19.99", rating: 4.6, imageUrl: "https://m.media-amazon.com/i.jpg", rankPosition: 1 },
      { externalId: "B000000002", title: "Item B000000002", price: null, rating: null, imageUrl: "https://m.media-amazon.com/i.jpg", rankPosition: 2 },
    ]);
  });
  it("accepts only amazon.com list links as categories", () => {
    expect(categoryFromUrl("https://www.amazon.com/Best-Sellers-Electronics-Headphones/zgbs/electronics/172541/ref=zg")).toEqual({ key: "electronics-172541", label: "Electronics Headphones", path: "electronics/172541" });
    expect(categoryFromUrl("https://evil.com/gp/bestsellers/kitchen")).toBeNull();
    expect(categoryFromUrl("https://www.amazon.com/dp/B000000001")).toBeNull();
  });
  it("explains a missing key and an unreadable page", async () => {
    await expect(fetchListPage("u", 1, {})).rejects.toMatchObject({ code: "scraper_missing" });
    const empty = vi.fn<(u: unknown) => Promise<Response>>(async () => new Response("<html></html>")) as unknown as typeof fetch;
    await expect(fetchListPage("https://a", 1, { SCRAPER_API_KEY: "k" }, empty)).rejects.toMatchObject({ code: "no_products" });
  });
});

describe("refreshPage", () => {
  it("counts new and known products and keeps the previous rank", async () => {
    const upsert = vi.fn<(a: unknown) => Promise<unknown>>(async () => ({}));
    const db = {
      siteSetting: { findUnique: async () => null },
      trendingProduct: { findMany: async () => [{ externalId: "B000000001", rankPosition: 7 }], upsert },
    } as unknown as Db;
    const items = parseListPage(card("B000000001", 1) + card("B000000002", 2), 1);
    await expect(refreshPage(db, { categoryKey: "kitchen", list: "BEST", page: 1 }, async () => items)).resolves.toEqual({ found: 2, added: 1, updated: 1 });
    expect(upsert.mock.calls[0]![0]).toMatchObject({ update: { previousRank: 7, rankPosition: 1 } });
  });
});
