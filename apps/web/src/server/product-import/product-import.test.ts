import { describe, expect, it, vi } from "vitest";
import { fullSizeImage, isAmazonImageUrl, marketplaceForHost, parseAmazonInput, resolveShortLink, withPartnerTag } from "./amazon";
import { parseAiListing, generateListing } from "./ai";
import { guessCategory } from "./categories";
import { creatorsCredentials, fetchFromCreatorsApi } from "./creators-api";
import { parseImportedImageUrls, parseSpecs } from "./images";
import { parseAmazonHtml } from "./scraper";
import { tidyTitle } from "./service";
import { ImportError, type AmazonProductData } from "./types";

describe("parseAmazonInput", () => {
  it("accepts bare ASINs and ISBN-10s", () => {
    expect(parseAmazonInput(" b0cx23v2zk ")).toEqual({ kind: "asin", asin: "B0CX23V2ZK", marketplace: null });
    expect(parseAmazonInput("030640615X")).toEqual({ kind: "asin", asin: "030640615X", marketplace: null });
  });
  it("reads ASIN + marketplace from product URLs of any storefront", () => {
    expect(parseAmazonInput("https://www.amazon.fr/Sony-WH1000XM5/dp/B09Y2MYL5C/ref=sr_1_1?th=1")).toEqual({ kind: "asin", asin: "B09Y2MYL5C", marketplace: "FR" });
    expect(parseAmazonInput("amazon.co.uk/gp/product/B08N5WRWNW")).toEqual({ kind: "asin", asin: "B08N5WRWNW", marketplace: "UK" });
    expect(parseAmazonInput("https://m.amazon.de/gp/aw/d/B07PGL2ZSL")).toMatchObject({ asin: "B07PGL2ZSL", marketplace: "DE" });
  });
  it("flags short links and rejects non-Amazon or ASIN-less input", () => {
    expect(parseAmazonInput("https://amzn.to/3abcDEF").kind).toBe("short");
    expect(parseAmazonInput("https://evil.example/dp/B09Y2MYL5C")).toEqual({ kind: "invalid", reason: "not_amazon" });
    expect(parseAmazonInput("https://amazon.com.evil.example/dp/B09Y2MYL5C")).toEqual({ kind: "invalid", reason: "not_amazon" });
    expect(parseAmazonInput("https://www.amazon.com/s?k=headphones")).toEqual({ kind: "invalid", reason: "no_asin" });
    expect(parseAmazonInput("   ")).toEqual({ kind: "invalid", reason: "empty" });
  });
  it("maps hosts strictly", () => {
    expect(marketplaceForHost("www.amazon.com.au")).toBe("AU");
    expect(marketplaceForHost("amazon.com")).toBe("US");
    expect(marketplaceForHost("notamazon.com")).toBeNull();
  });
});

describe("resolveShortLink (SSRF guard)", () => {
  const redirect = (location: string) => new Response(null, { status: 301, headers: { location } });
  it("follows Amazon redirects to the product page", async () => {
    const f = vi.fn().mockResolvedValueOnce(redirect("https://www.amazon.it/dp/B0CX23V2ZK?tag=x"));
    const r = await resolveShortLink(new URL("https://amzn.to/abc"), f as unknown as typeof fetch);
    expect(r).toEqual({ kind: "asin", asin: "B0CX23V2ZK", marketplace: "IT" });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("never requests a non-Amazon redirect target", async () => {
    const f = vi.fn().mockResolvedValueOnce(redirect("http://169.254.169.254/latest/meta-data"));
    const r = await resolveShortLink(new URL("https://amzn.to/abc"), f as unknown as typeof fetch);
    expect(r).toEqual({ kind: "invalid", reason: "not_amazon" });
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("image helpers", () => {
  it("allows only HTTPS Amazon CDN images", () => {
    expect(isAmazonImageUrl("https://m.media-amazon.com/images/I/61abc.jpg")).toBe(true);
    expect(isAmazonImageUrl("http://m.media-amazon.com/images/I/61abc.jpg")).toBe(false);
    expect(isAmazonImageUrl("https://m.media-amazon.com.evil.io/x.jpg")).toBe(false);
    expect(isAmazonImageUrl("https://m.media-amazon.com:8443/x.jpg")).toBe(false);
    expect(isAmazonImageUrl("https://localhost/x.jpg")).toBe(false);
  });
  it("strips size modifiers", () => {
    expect(fullSizeImage("https://m.media-amazon.com/images/I/61abc._AC_SX679_.jpg")).toBe("https://m.media-amazon.com/images/I/61abc.jpg");
    expect(fullSizeImage("https://m.media-amazon.com/images/I/61abc.jpg")).toBe("https://m.media-amazon.com/images/I/61abc.jpg");
  });
  it("parses the form fields defensively", () => {
    expect(parseImportedImageUrls(JSON.stringify(["https://m.media-amazon.com/images/I/a.jpg", "https://evil.io/b.jpg", "https://m.media-amazon.com/images/I/a.jpg"])))
      .toEqual(["https://m.media-amazon.com/images/I/a.jpg"]);
    expect(parseImportedImageUrls("not json")).toEqual([]);
    expect(parseSpecs(JSON.stringify({ Brand: "Sony", Weight: 250, "": "x" }))).toEqual({ Brand: "Sony" });
    expect(parseSpecs("[1,2]")).toBeNull();
  });
  it("adds an Associate tag", () => {
    expect(withPartnerTag("https://www.amazon.fr/dp/B0CX23V2ZK", "shop-21")).toBe("https://www.amazon.fr/dp/B0CX23V2ZK?tag=shop-21");
    expect(withPartnerTag("https://www.amazon.fr/dp/B0CX23V2ZK", null)).toBe("https://www.amazon.fr/dp/B0CX23V2ZK");
  });
});

const PAGE = `<!doctype html><html><head><meta property="og:image" content="https://m.media-amazon.com/images/I/og.jpg"></head><body>
<div id="wayfinding-breadcrumbs_feature_div"><ul><li><a>High-Tech</a></li><li><a>Casques audio</a></li></ul></div>
<span id="productTitle">  Sony WH-1000XM5 Casque sans fil à réduction de bruit, Bluetooth, 30 h d'autonomie - Noir  </span>
<a id="bylineInfo">Visitez la boutique Sony</a>
<span id="acrPopover" title="4,6 sur 5 étoiles"></span><span id="acrCustomerReviewText">12 345 évaluations</span>
<div id="corePriceDisplay_desktop_feature_div"><span class="a-price"><span class="a-offscreen">349,00&nbsp;€</span></span></div>
<div id="productOverview_feature_div"><table><tr><td class="a-span3">Marque</td><td class="a-span9">Sony</td></tr><tr><td>Couleur</td><td>Noir</td></tr></table></div>
<div id="feature-bullets"><ul><li><span class="a-list-item"> Réduction de bruit de pointe avec 8 micros </span></li><li><span class="a-list-item">Autonomie de 30 heures</span></li></ul></div>
<table id="productDetails_techSpec_section_1"><tr><th>Poids du produit</th><td>&lrm;250 g</td></tr><tr><th>ASIN</th><td>B09Y2MYL5C</td></tr></table>
<script>var data = {'colorImages': { 'initial': A.$.parseJSON('[{"hiRes":"https://m.media-amazon.com/images/I/61one._AC_SL1500_.jpg","large":"https://m.media-amazon.com/images/I/41one.jpg","main":{"https://m.media-amazon.com/images/I/61one._AC_SX679_.jpg":[679,679]}},{"hiRes":null,"large":"https://m.media-amazon.com/images/I/41two._AC_.jpg"}]')},'colorToAsin': {}};</script>
</body></html>`;

describe("parseAmazonHtml", () => {
  it("extracts a full product from a storefront page", () => {
    const p = parseAmazonHtml(PAGE, "B09Y2MYL5C", "FR");
    expect(p.title).toMatch(/^Sony WH-1000XM5 Casque/);
    expect(p.brand).toBe("Sony");
    expect(p.priceLabel).toBe("349,00 €");
    expect(p.rating).toBe(4.6);
    expect(p.reviewCount).toBe(12345);
    expect(p.bulletPoints).toEqual(["Réduction de bruit de pointe avec 8 micros", "Autonomie de 30 heures"]);
    expect(p.specs).toMatchObject({ Marque: "Sony", Couleur: "Noir", "Poids du produit": "250 g" });
    expect(p.specs).not.toHaveProperty("ASIN");
    expect(p.images).toEqual(["https://m.media-amazon.com/images/I/61one.jpg", "https://m.media-amazon.com/images/I/41two.jpg"]);
    expect(p.categoryPath).toEqual(["High-Tech", "Casques audio"]);
    expect(p.url).toBe("https://www.amazon.fr/dp/B09Y2MYL5C");
  });
  it("reports captcha walls and non-product pages as typed errors", () => {
    expect(() => parseAmazonHtml("<form action='/errors/validateCaptcha'></form>", "B09Y2MYL5C", "US")).toThrow(ImportError);
    expect(() => parseAmazonHtml("<html><body>Sorry</body></html>", "B09Y2MYL5C", "US")).toThrowError(/No Amazon product/);
  });
});

describe("AI listing", () => {
  it("validates and clamps model JSON (fenced or not)", () => {
    const l = parseAiListing('```json\n{"name":"<b>Sony WH-1000XM5</b> Wireless Headphones","overview":"Premium noise-cancelling headphones.","highlights":["- 30 h battery","x"],"category":"Electronics"}\n```');
    expect(l).toEqual({ name: "Sony WH-1000XM5 Wireless Headphones", overview: "Premium noise-cancelling headphones.", highlights: ["30 h battery"], category: "Electronics" });
    expect(parseAiListing('{"name":"A","overview":"short"}')).toBeNull();
    expect(parseAiListing("not json")).toBeNull();
    expect(parseAiListing('{"name":"Good name","overview":"A sufficiently long overview.","category":"Toys"}')?.category).toBeNull();
  });

  const product: AmazonProductData = {
    asin: "B09Y2MYL5C", marketplace: "FR", url: "https://www.amazon.fr/dp/B09Y2MYL5C", title: "Sony WH-1000XM5", brand: "Sony", priceLabel: null,
    bulletPoints: [], description: null, specs: {}, images: [], rating: null, reviewCount: null, categoryPath: [], histogram: null, reviews: [],
  };
  const groqOk = () => new Response(JSON.stringify({ choices: [{ message: { content: '{"name":"Sony WH-1000XM5","overview":"Wireless noise-cancelling headphones.","highlights":[],"category":"Electronics"}' } }] }), { status: 200 });

  it("falls back to Groq when Gemini is rate-limited", async () => {
    const f = vi.fn(async (url: string | URL | Request) => (String(url).includes("generativelanguage") ? new Response("{}", { status: 429 }) : groqOk()));
    const r = await generateListing(product, { geminiAllowed: true, env: { GEMINI_API_KEY: "g", GROQ_API_KEY: "q" }, fetchImpl: f as unknown as typeof fetch });
    expect(r.provider).toBe("GROQ");
    expect(r.listing?.category).toBe("Electronics");
  });
  it("skips Gemini once its daily budget is spent", async () => {
    const f = vi.fn<(url: string | URL | Request) => Promise<Response>>(async () => groqOk());
    const r = await generateListing(product, { geminiAllowed: false, env: { GEMINI_API_KEY: "g", GROQ_API_KEY: "q" }, fetchImpl: f as unknown as typeof fetch });
    expect(r.provider).toBe("GROQ");
    expect(f.mock.calls.every(([u]) => !String(u).includes("generativelanguage"))).toBe(true);
  });
  it("returns NONE (never throws) when every provider fails", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 500 }));
    const r = await generateListing(product, { geminiAllowed: true, env: { GEMINI_API_KEY: "g", GROQ_API_KEY: "q" }, fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({ provider: "NONE", listing: null });
  });
});

describe("Creators API eligibility", () => {
  it("reports AssociateNotEligible distinctly and skips the API for an hour", async () => {
    const creds = { credentialId: "id", credentialSecret: "s", version: "3.2", partnerTag: "t-21" };
    const f = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("/auth/o2/token")
        ? new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 })
        : new Response(JSON.stringify({ reason: "AssociateNotEligible", type: "AccessDeniedException" }), { status: 403 }));
    await expect(fetchFromCreatorsApi("B09XS7JWHH", "ES", creds, "t-21", f as unknown as typeof fetch)).rejects.toMatchObject({ code: "api_not_eligible" });
    const calls = f.mock.calls.length;
    await expect(fetchFromCreatorsApi("B09XS7JWHH", "ES", creds, "t-21", f as unknown as typeof fetch)).rejects.toMatchObject({ code: "api_not_eligible" });
    expect(f.mock.calls.length).toBe(calls);
  });
});

describe("helpers", () => {
  it("guesses categories from breadcrumbs in several languages", () => {
    expect(guessCategory(["High-Tech", "Casques audio"], "")).toBe("Electronics");
    expect(guessCategory(["Cuisine et Maison"], "")).toBe("Home & Kitchen");
    expect(guessCategory([], "Électronique portable")).toBe("Electronics");
    expect(guessCategory([], "Something")).toBe("General");
  });
  it("shortens SEO titles to 120 characters at a separator", () => {
    const long = `Sony WH-1000XM5 Wireless Noise Cancelling Headphones - ${"very long keyword stuffing ".repeat(6)}`;
    const t = tidyTitle(long);
    expect(t.length).toBeLessThanOrEqual(120);
    expect(t).toBe("Sony WH-1000XM5 Wireless Noise Cancelling Headphones");
  });
  it("reads Creators API credentials per marketplace and ignores placeholders", () => {
    expect(creatorsCredentials("FR", { FR_AMAZON_CREDENTIAL_ID: "id", FR_AMAZON_CREDENTIAL_SECRET: "s", FR_AMAZON_PARTNER_TAG: "t-21" }))
      .toEqual({ credentialId: "id", credentialSecret: "s", version: "3.2", partnerTag: "t-21" });
    expect(creatorsCredentials("FR", { FR_AMAZON_CREDENTIAL_ID: "your_credential_id_here", FR_AMAZON_CREDENTIAL_SECRET: "s" })).toBeNull();
    expect(creatorsCredentials("US", { FR_AMAZON_CREDENTIAL_ID: "id", FR_AMAZON_CREDENTIAL_SECRET: "s" })).toBeNull();
  });
});
