import { describe, expect, it } from "vitest";
import { storeName } from "./store-name";

describe("storeName", () => {
  it("names the big stores and nothing else", () => {
    expect(storeName("https://www.amazon.co.uk/dp/B000000001")).toBe("Amazon");
    expect(storeName("https://www.ebay.com/itm/1")).toBe("eBay");
    expect(storeName("https://www.walmart.com/ip/1")).toBe("Walmart");
    expect(storeName("https://amazon.evil.example.com/x")).toBeNull();
    expect(storeName("not a url")).toBeNull();
  });
});