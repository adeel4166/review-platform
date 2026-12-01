import { afterEach, describe, expect, it } from "vitest";
import { HttpError } from "./http";
import { hasAffiliateTag, isAmazonLink, publicPrice } from "./pricing";
import { isBotUserAgent, safeStoreUrl } from "./outbound";
import { assertAllowedText } from "./content-rules";

describe("pricing", () => {
  it("never shows a stored Amazon price; other stores keep theirs", () => {
    expect(publicPrice({ priceLabel: "$20", purchaseUrl: "https://www.amazon.de/dp/B000000001" })).toBeNull();
    expect(publicPrice({ priceLabel: "Rs 1,500", purchaseUrl: "https://shop.example.com/p/1" })).toBe("Rs 1,500");
    expect(publicPrice({ priceLabel: null, purchaseUrl: "https://shop.example.com" })).toBeNull();
  });
  it("detects Amazon links and Associates tags", () => {
    expect(isAmazonLink("https://amazon.co.uk/dp/B000000001")).toBe(true);
    expect(isAmazonLink("https://amazon-deals.example.com")).toBe(false);
    expect(hasAffiliateTag("https://www.amazon.fr/dp/B000000001?tag=abc-21")).toBe(true);
    expect(hasAffiliateTag("https://www.amazon.fr/dp/B000000001")).toBe(false);
    expect(hasAffiliateTag("https://shop.example.com/?tag=x")).toBe(false);
  });
});

describe("outbound store links", () => {
  it("accepts public http(s) domains and adds https", () => {
    expect(safeStoreUrl("shop.example.com/item")).toBe("https://shop.example.com/item");
    expect(safeStoreUrl("https://www.daraz.pk/products/x")).toBe("https://www.daraz.pk/products/x");
  });
  it("rejects unsafe or hidden destinations", () => {
    for (const bad of ["javascript:alert(1)", "http://127.0.0.1/x", "http://localhost:3000", "https://bit.ly/abc", "https://user:pw@shop.example.com", "https://shop.example.com:8443/x", "http://intranet/", "ftp://files.example.com"]) {
      expect(safeStoreUrl(bad)).toBeNull();
    }
  });
  it("treats crawlers and link previews as bots", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBotUserAgent("WhatsApp/2.23")).toBe(true);
    expect(isBotUserAgent(null)).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36")).toBe(false);
  });
});

describe("content rules for instantly published text", () => {
  afterEach(() => { delete process.env.MODERATION_BLOCKLIST; delete process.env.MODERATION_BAD_URL_HOSTS; });
  it("does nothing when no rules are configured", () => {
    expect(() => assertAllowedText("anything at all")).not.toThrow();
  });
  it("refuses blocklisted words and bad link hosts", () => {
    process.env.MODERATION_BLOCKLIST = "buy followers";
    process.env.MODERATION_BAD_URL_HOSTS = "spam.example";
    expect(() => assertAllowedText("Want to BUY FOLLOWERS?")).toThrow(HttpError);
    expect(() => assertAllowedText("see https://spam.example/x")).toThrow(HttpError);
    expect(() => assertAllowedText("Lovely product, works well")).not.toThrow();
  });
});
