import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import { compareTerm, matchModel, parseWalmart } from "./store-search";

const row = { id: "A1", name: "Bissell 2033M Featherweight", price: 35, image: "https://i5.walmartimages.com/a.jpg", url: "https://www.walmart.com/ip/x/123?from=search", rating: { average_rating: 4.4, number_of_reviews: 900 } };

describe("Walmart results", () => {
  it("reads price, rating and a clean store link", () => {
    expect(parseWalmart({ items: [row] })[0]).toMatchObject({ asin: "A1", priceLabel: "$35.00", stars: 4.4, reviews: 900, url: "https://www.walmart.com/ip/x/123" });
  });
  it("drops links that are not walmart.com", () => {
    expect(parseWalmart({ items: [{ ...row, url: "https://walmart.com.evil.example/ip/1" }, { ...row, url: "javascript:alert(1)" }] })).toEqual([]);
  });
  it("searches by title and marks only items carrying the model number", () => {
    const c = compareTerm({ brand: "BISSELL", title: "Bissell Featherweight Stick Vacuum, Lightweight", specs: [["Item model number", "2033M"]] });
    expect(c).toEqual({ term: "Bissell Featherweight Stick Vacuum", model: "2033M" });
    const items = parseWalmart({ items: [{ ...row, id: "B", name: "Other vacuum" }, row] });
    expect(matchModel(items, c.model).map((i) => i.sameModel)).toEqual([true, false]);
  });
});