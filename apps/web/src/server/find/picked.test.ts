import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import type { Db } from "../db";
import { loadPicked, parsePicks } from "./picked";

describe("picked store products", () => {
  it("accepts store|id|search, drops junk and repeats, stops at four", () => {
    const raw = ["amazon|B000000001|vacuum", "amazon|B000000001|vacuum", "ebay|123456|x", "walmart|a b!|x", "walmart|AB12CD34|a|b", "amazon|B000000002|v", "amazon|B000000003|v", "amazon|B000000004|v"];
    const out = parsePicks(raw);
    expect(out).toHaveLength(4);
    expect(out[1]).toEqual({ store: "walmart", id: "AB12CD34", q: "a|b" });
  });
  it("builds facts from the cached search row only", async () => {
    const card = { asin: "AB12CD34", title: "Vac", image: null, price: 59, priceLabel: "$59.00", stars: 4.5, reviews: 800, bestSeller: false, bought: null, position: 1, url: "https://www.walmart.com/ip/x/1" };
    const findUnique = vi.fn<(a: { where: { store_queryKey: { store: string } } }) => Promise<unknown>>(async (a) => (a.where.store_queryKey.store === "walmart" ? { results: [card] } : null));
    const [p] = await loadPicked({ storeSearch: { findUnique } } as unknown as Db, [{ store: "walmart", id: "AB12CD34", q: "vacuum" }], {});
    expect(p).toMatchObject({ name: "Vac", facts: { store: "Walmart", price: "$59.00", rating: 4.5, buyUrl: card.url } });
  });
});
