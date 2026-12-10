import { describe, expect, it } from "vitest";
import { buildGoogleReviewsFeed, feedTokenOk, type FeedReview } from "./google-reviews-feed";

const r: FeedReview = {
  id: "rv1", rating: 4, title: "Good <b>& solid</b>", body: "Works well.\u0001", publishedAt: new Date("2026-11-01T10:00:00Z"), editedAt: null,
  author: { displayName: "Ana" },
  product: { slug: "phone-x", name: "Phone X", brandName: "Acme", gtin: "0123456789012", mpn: null, purchaseUrl: "https://www.amazon.com/dp/B0ABCDEFGH?tag=x" },
};

describe("google product reviews feed", () => {
  it("token must match exactly; no token configured means off", () => {
    expect(feedTokenOk("abc", { GOOGLE_REVIEWS_FEED_TOKEN: "abc" })).toBe(true);
    expect(feedTokenOk("abd", { GOOGLE_REVIEWS_FEED_TOKEN: "abc" })).toBe(false);
    expect(feedTokenOk("abc", {})).toBe(false);
    expect(feedTokenOk(null, { GOOGLE_REVIEWS_FEED_TOKEN: "abc" })).toBe(false);
  });
  it("builds schema 2.3 entries with identifiers and escaped text", () => {
    const xml = buildGoogleReviewsFeed([r], "https://rp.example", "Review Platform");
    expect(xml).toContain("<version>2.3</version>");
    expect(xml).toContain("<review_id>rv1</review_id>");
    expect(xml).toContain("<title>Good &lt;b&gt;&amp; solid&lt;/b&gt;</title>");
    expect(xml).toContain("<content>Works well.</content>");
    expect(xml).toContain('<overall min="1" max="5">4</overall>');
    expect(xml).toContain("<gtin>0123456789012</gtin>");
    expect(xml).toContain("<brand>Acme</brand>");
    expect(xml).toContain("<asin>B0ABCDEFGH</asin>");
    expect(xml).toContain("<product_url>https://rp.example/products/phone-x</product_url>");
    expect(xml).toContain("<review_timestamp>2026-11-01T10:00:00.000Z</review_timestamp>");
  });
});
