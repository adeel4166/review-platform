import { load } from "cheerio";
import { describe, expect, it } from "vitest";
import { buildBuyerInsight, parseInsight, publicExternal, ruleInsight, ruleScore, signSnapshot, validHistogram, verifySnapshot, type ExternalSnapshot } from "./insight";
import { parseHistogram, parseReviews, splitDescription } from "./scraper";
import { composeDescription, tidyBullet } from "./service";
import { isValidGtin, listingQuality, normalizeGtin } from "../product-listing";
import type { AmazonProductData } from "./types";

process.env.AUTH_SECRET ??= "test-secret-for-snapshots";
const now = new Date("2026-12-11T10:00:00Z");

const product: AmazonProductData = {
  asin: "B0HQ6N2VSF", marketplace: "US", url: "https://www.amazon.com/dp/B0HQ6N2VSF", title: "HP OmniBook", brand: "HP", priceLabel: null,
  bulletPoints: [], description: null, specs: {}, images: [], rating: 4.5, reviewCount: 320, categoryPath: [],
  histogram: { "5": 70, "4": 15, "3": 5, "2": 3, "1": 7 },
  reviews: [
    { rating: 5, title: "Great", body: "Fast and light, battery lasts all day.", verified: true },
    { rating: 2, title: "Fan noise", body: "The fan gets loud under load.", verified: true },
  ],
};

describe("description cleanup", () => {
  it("moves pasted spec rows to specs and drops headings", () => {
    const specs: Record<string, string> = {};
    const out = splitDescription("GENERAL INFORMATION\nBrand: HP\nSeries: OmniBook 5\nA thin laptop made for students and busy workers.", specs);
    expect(specs).toEqual({ Brand: "HP", Series: "OmniBook 5" });
    expect(out).toBe("A thin laptop made for students and busy workers.");
  });
  it("tidies shouted bullet labels and keeps intro short", () => {
    expect(tidyBullet("POWERFUL PERFORMANCE — Runs apps fast.")).toBe("Powerful Performance: Runs apps fast.");
    const d = composeDescription({ bulletPoints: [], description: "One. ".repeat(200) }, null, []);
    expect(d.length).toBeLessThanOrEqual(451);
  });
});

describe("review + histogram parsing", () => {
  it("reads reviews with stars and verified badge", () => {
    const $ = load(`<div data-hook="review" id="R1"><i data-hook="review-star-rating"><span>4.0 out of 5 stars</span></i>
      <a data-hook="review-title"><span>Good value</span></a><span data-hook="avp-badge">Verified Purchase</span>
      <span data-hook="review-body"><span>Works well for daily office use.</span></span></div>`);
    expect(parseReviews($)).toEqual([{ rating: 4, title: "Good value", body: "Works well for daily office use.", verified: true }]);
  });
  it("reads the star histogram", () => {
    const html = ["5", "4", "3", "2", "1"].map((s, i) => `<a aria-label="${[60, 20, 10, 5, 5][i]} percent of reviews have ${s} stars"></a>`).join("");
    expect(parseHistogram(load(`<div id="histogramTable">${html}</div>`))).toEqual({ "5": 60, "4": 20, "3": 10, "2": 5, "1": 5 });
  });
});

describe("buyer insight", () => {
  it("parses a valid model answer and rejects links", () => {
    const ok = parseInsight('```json\n{"verdict":"BUY","score":8,"summary":"Buyers like the speed.","pros":["Fast"],"cons":["Loud fan"],"whoFor":"Students","confidence":"HIGH"}\n```');
    expect(ok?.verdict).toBe("BUY");
    expect(parseInsight('{"verdict":"BUY","score":8,"summary":"see https://x.y","confidence":"LOW"}')).toBeNull();
    expect(parseInsight("not json")).toBeNull();
  });
  it("caps confidence by sample size and falls back to rules", async () => {
    const gen = async () => ({ text: '{"verdict":"BUY","score":9,"summary":"Buyers like it a lot.","confidence":"HIGH"}', provider: "GROQ" as const });
    const i = await buildBuyerInsight(product, { geminiAllowed: true, now, gen: gen as never });
    expect(i).toMatchObject({ verdict: "BUY", provider: "GROQ", confidence: "LOW", reviewsRead: 2 });
    const r = await buildBuyerInsight(product, { geminiAllowed: true, now, gen: (async () => null) as never });
    expect(r?.provider).toBe("RULES");
    expect(ruleInsight({ rating: 3.2, reviewCount: 100, histogram: null }, now)?.verdict).toBe("AVOID");
    // A perfect rating from few buyers is not 10/10.
    expect(ruleScore(5, 11)).toBeLessThan(8.5);
    expect(ruleScore(4.7, 5000)).toBeGreaterThan(8.5);
  });
});

describe("signed snapshot", () => {
  const snap: ExternalSnapshot = { source: "amazon.com", url: product.url, asin: product.asin, rating: 4.5, ratingCount: 320, histogram: product.histogram, insight: null, fetchedAt: now.toISOString() };
  const token = signSnapshot("s1", snap, now);
  it("verifies only for the same seller, ASIN and before expiry", () => {
    expect(verifySnapshot(token, "s1", "https://www.amazon.com/dp/B0HQ6N2VSF?tag=x", now)?.rating).toBe(4.5);
    expect(verifySnapshot(token, "s2", product.url, now)).toBeNull();
    expect(verifySnapshot(token, "s1", "https://www.amazon.com/dp/B000000000", now)).toBeNull();
    expect(verifySnapshot(token, "s1", product.url, new Date(now.getTime() + 7 * 3600_000))).toBeNull();
    const tampered = Buffer.from(JSON.stringify({ s: "s1", e: now.getTime() + 1e6, d: { ...snap, rating: 5 } })).toString("base64url") + "." + token.split(".")[1];
    expect(verifySnapshot(tampered, "s1", product.url, now)).toBeNull();
  });
  it("public DTO is null without data", () => {
    expect(publicExternal({ externalSource: null, externalUrl: null, externalRating: null, externalRatingCount: null, externalHistogram: null, externalInsight: null, externalFetchedAt: null })).toBeNull();
  });
});

describe("listing helpers", () => {
  it("validates GTIN check digits", () => {
    expect(isValidGtin(normalizeGtin("4006381-333931"))).toBe(true);
    expect(isValidGtin("4006381333932")).toBe(false);
  });
  it("scores listing quality", () => {
    expect(listingQuality({ name: "HP OmniBook 5 Laptop", description: "x".repeat(250), photos: 4, specs: 10, price: true, buyLink: true, category: true, gtin: true }).score).toBe(100);
  });
});

describe("histogram validation (QA C3)", () => {
  it("rejects the broken MSI histogram (246% in total) and its verdict", () => {
    const broken = { "5": 73, "4": 11, "3": 73, "2": 16, "1": 73 };
    expect(validHistogram(broken, 4.4)).toBeNull();
    const r = ruleInsight({ rating: 4.4, reviewCount: 120, histogram: broken }, new Date("2026-12-11T00:00:00Z"));
    expect(r?.verdict).toBe("BUY");
    expect(r?.summary).not.toContain("1 or 2 stars");
  });
  it("rejects a histogram whose average does not match the rating", () => {
    expect(validHistogram({ "5": 10, "4": 10, "3": 10, "2": 10, "1": 60 }, 4.5)).toBeNull();
    expect(validHistogram({ "5": 70, "4": 15, "3": 5, "2": 3, "1": 7 }, 4.4)).toEqual({ "5": 70, "4": 15, "3": 5, "2": 3, "1": 7 });
  });
  it("a stored broken histogram is hidden and the verdict rebuilt from the rating", () => {
    const out = publicExternal({
      externalSource: "amazon.com", externalUrl: "https://www.amazon.com/dp/B0GVPSK8M7", externalRating: 4.4, externalRatingCount: 120,
      externalHistogram: { "5": 73, "4": 11, "3": 73, "2": 16, "1": 73 },
      externalInsight: { verdict: "AVOID", score: 7.3, summary: "89% of ratings are 1 or 2 stars.", pros: [], cons: [], whoFor: null, confidence: "LOW", reviewsRead: 0, provider: "RULES", generatedAt: "2026-12-10T00:00:00.000Z" },
      externalFetchedAt: new Date("2026-12-10T00:00:00Z"),
    });
    expect(out?.histogram).toBeNull();
    expect(out?.insight?.verdict).toBe("BUY");
  });
  it("parses the newer aria-label wording", () => {
    const html = [5, 4, 3, 2, 1].map((s, i) => `<a aria-label="${s} stars represent ${[60, 20, 10, 5, 5][i]}% of rating"></a>`).join("");
    expect(parseHistogram(load(`<div id="histogramTable">${html}</div>`))).toEqual({ "5": 60, "4": 20, "3": 10, "2": 5, "1": 5 });
  });
});

describe("no review text", () => {
  it("keeps the rating-based score and adds AI notes from the product details only", async () => {
    const p = { title: "Vacuum", rating: 4.4, reviewCount: 900, histogram: null, reviews: [], bulletPoints: ["Light"], description: null, specs: {}, priceLabel: "$35" };
    const gen = async () => ({ provider: "GEMINI" as const, text: '{"good":["Light to carry"],"check":["Corded"],"whoFor":"Small homes"}' });
    const out = await buildBuyerInsight(p as never, { geminiAllowed: true, now: new Date(0), gen });
    expect(out).toMatchObject({ provider: "RULES", pros: [], details: { good: ["Light to carry"], check: ["Corded"] } });
  });
});