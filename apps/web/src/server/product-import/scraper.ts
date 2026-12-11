import { load, type CheerioAPI } from "cheerio";
import { MARKETPLACES, fullSizeImage, isAmazonImageUrl, productUrl, type MarketplaceCode } from "./amazon";
import { ImportError, type AmazonProductData, type ImportSource } from "./types";
import { validHistogram } from "./insight";

const MAX_IMAGES = 8;
const MAX_SPECS = 30;
const MAX_BULLETS = 10;

/** Invisible direction marks and NBSPs Amazon sprinkles through its detail tables. */
const clean = (s: string | undefined | null) =>
  (s ?? "").replace(/[\u200e\u200f\u202a-\u202e\u00a0]/g, " ").replace(/\s+/g, " ").trim();

// Rows that are noise on a product listing (ratings/ranks are shown separately; ASIN is added explicitly).
const SKIP_SPEC = /^(asin|customer reviews|avis (des )?clients|kundenrezensionen|recensioni dei clienti|opiniones de los clientes|best ?sellers? rank|classement des meilleures ventes|amazon bestseller-rang|posizione nella classifica bestseller|clasificaci[óo]n en los m[áa]s vendidos|date first available|customer package type|external testing certification|item type name|brand name$|number of packs|date de mise en ligne|im angebot von amazon\.de seit|disponibile su amazon\.it a partire dal|producto en amazon\.es desde)/i;

function addSpec(specs: Record<string, string>, rawKey: string, rawVal: string) {
  const key = clean(rawKey).replace(/\s*:\s*$/, "").slice(0, 80);
  const val = clean(rawVal);
  if (!key || !val || val.length > 300 || SKIP_SPEC.test(key) || key in specs) return;
  if (Object.keys(specs).length >= MAX_SPECS) return;
  specs[key] = val;
}

/** Text of an element with line breaks between block elements (Amazon glues headings and rows together otherwise). */
function blockText($: CheerioAPI, el: Parameters<CheerioAPI>[0]): string {
  const c = $(el).first().clone();
  c.find("script, style, noscript").remove();
  c.find("br").replaceWith("\n");
  c.find("p, div, li, h1, h2, h3, h4, h5, h6, tr, table, ul, ol, section").each((_, x) => { $(x).append("\n"); });
  return c.text().split("\n").map(clean).filter(Boolean).join("\n");
}

const SPEC_LINE = /^([A-Za-z\u00c0-\u024f][^:\n]{1,50}?)\s*:\s*(\S.{0,250})$/;
const HEADING_LINE = /^[A-Z0-9 &/,()+-]{3,48}$/;

/**
 * Splits a scraped description into prose and spec rows. Many listings paste a whole spec sheet ("GENERAL INFORMATION",
 * "Brand: HP", ...) into the description; those rows go to the spec table and headings are dropped. Exported for tests.
 */
export function splitDescription(text: string, specs: Record<string, string>): string | null {
  const prose: string[] = [];
  for (const line of text.split("\n")) {
    const m = SPEC_LINE.exec(line);
    if (m && !/[.!?]\s/.test(m[2]!)) { addSpec(specs, m[1]!, m[2]!); continue; }
    if (HEADING_LINE.test(line) && line === line.toUpperCase()) continue;
    if (line.length >= 3) prose.push(line);
  }
  const out = prose.join("\n").trim();
  return out.length >= 20 ? out.slice(0, 2000) : null;
}

/** Star histogram (percent per star). Handles the aria-label list and the older table layout. Exported for tests. */
export function parseHistogram($: CheerioAPI): Record<"1" | "2" | "3" | "4" | "5", number> | null {
  const out: Partial<Record<"1" | "2" | "3" | "4" | "5", number>> = {};
  $("#histogramTable [aria-label], #cm_cr_dp_d_rating_histogram [aria-label]").each((_, el) => {
    // "73 percent of reviews have 5 stars" and "5 stars represent 73% of rating" (both Amazon layouts).
    const label = $(el).attr("aria-label") ?? "";
    const m = /(\d{1,3})\s*(?:%|percent)[^\d]*?([1-5])\s*star/i.exec(label);
    const r = m ? null : /\b([1-5])\s*stars?\b[^\d%]*?(\d{1,3})\s*(?:%|percent)/i.exec(label);
    if (m) out[m[2] as "1"] ??= Math.min(100, Number(m[1]));
    else if (r) out[r[1] as "1"] ??= Math.min(100, Number(r[2]));
  });
  if (Object.keys(out).length < 5) {
    $("#histogramTable tr, #histogramTable li").each((_, el) => {
      if ($(el).find("tr, li").length) return; // a wrapper row holds every star: read the inner rows only
      const m = /^\s*([1-5])\s*stars?\b[^\d%]*?(\d{1,3})\s*%/i.exec(clean($(el).text()));
      if (m) out[m[1] as "1"] ??= Math.min(100, Number(m[2]));
    });
  }
  return Object.keys(out).length === 5 ? validHistogram(out, null) : null;
}

/** Reviews printed on the product page (max 15). Used only as AI input for the buyer verdict. Exported for tests. */
export function parseReviews($: CheerioAPI): { rating: number; title: string; body: string; verified: boolean }[] {
  const out: { rating: number; title: string; body: string; verified: boolean }[] = [];
  const seen = new Set<string>();
  $('[data-hook="review"]').each((_, el) => {
    if (out.length >= 15) return;
    const r = $(el);
    const id = r.attr("id") ?? "";
    if (id && seen.has(id)) return;
    const starText = clean(r.find('[data-hook="review-star-rating"], [data-hook="cmps-review-star-rating"], .review-rating').first().text());
    const rating = Number.parseFloat(starText.replace(",", "."));
    const titleEl = r.find('[data-hook="review-title"]').first();
    const title = clean(titleEl.find("span").not(".a-icon-alt").last().text() || titleEl.text()).replace(/^\d[.,]\d out of 5 stars\s*/i, "");
    const body = blockText($, r.find('[data-hook="review-body"]').first()).replace(/\s*Read more$/i, "");
    if (!Number.isFinite(rating) || rating < 1 || rating > 5 || body.length < 10) return;
    if (id) seen.add(id);
    out.push({ rating: Math.round(rating), title: title.slice(0, 200), body: body.slice(0, 1200), verified: r.find('[data-hook="avp-badge"], [data-hook="avp-badge-linkless"]').length > 0 });
  });
  return out;
}

function parsePrice($: CheerioAPI): string | null {
  const blocks = ["#corePriceDisplay_desktop_feature_div", "#corePrice_feature_div", "#corePrice_desktop", "#apex_desktop", "#buybox"];
  for (const b of blocks) {
    const off = clean($(`${b} .a-price:not(.a-text-price) .a-offscreen`).first().text());
    if (off && /\d/.test(off)) return off.slice(0, 40);
    const whole = clean($(`${b} .a-price-whole`).first().text()).replace(/[.,]$/, "");
    if (whole) {
      const frac = clean($(`${b} .a-price-fraction`).first().text());
      const sym = clean($(`${b} .a-price-symbol`).first().text());
      const sep = /,/.test($(`${b} .a-price-decimal`).first().text()) ? "," : ".";
      const num = frac ? `${whole}${sep}${frac}` : whole;
      return (sym && /^[^\d\s]+$/.test(sym) ? (sep === "," ? `${num} ${sym}` : `${sym}${num}`) : num).slice(0, 40);
    }
  }
  for (const sel of ["#priceblock_ourprice", "#priceblock_dealprice", "#priceblock_saleprice", "#price_inside_buybox", "#kindle-price", "#price"]) {
    const v = clean($(sel).first().text());
    if (v && /\d/.test(v)) return v.slice(0, 40);
  }
  return null;
}

/**
 * Returns the JSON array text of the on-screen variant's gallery:
 * `'colorImages': { 'initial': [ ... ] }` or `'colorImages': { 'initial': A.$.parseJSON('[ ... ]') }`.
 * Scans brackets (string-aware) because the objects contain nested arrays such as `"main": {"url": [679, 679]}`.
 */
function initialGallery(html: string): string | null {
  const marker = /['"]colorImages['"]\s*:\s*\{\s*['"]initial['"]\s*:\s*/.exec(html);
  if (!marker) return null;
  const start = html.indexOf("[", marker.index + marker[0].length);
  if (start === -1 || start - (marker.index + marker[0].length) > 40) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < Math.min(html.length, start + 400_000); i++) {
    const c = html[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "[") depth++;
    else if (c === "]" && --depth === 0) return html.slice(start, i + 1);
  }
  return null;
}

function parseImages($: CheerioAPI, html: string): string[] {
  const out: string[] = [];
  const push = (u: string | null | undefined) => {
    if (!u) return;
    const full = fullSizeImage(u.replace(/\\\//g, "/"));
    if (isAmazonImageUrl(full) && !/transparent-pixel|spacer|grey-pixel|sprite/i.test(full) && !out.includes(full)) out.push(full);
  };
  // 1. The gallery for the variant on screen; per photo the hi-res file, else the large one.
  const gallery = initialGallery(html);
  if (gallery) {
    type Photo = { hiRes?: string | null; large?: string | null };
    let items: Photo[] | null = null;
    try {
      const parsed: unknown = JSON.parse(gallery.replace(/\\'/g, "'"));
      if (Array.isArray(parsed)) items = parsed as Photo[];
    } catch { /* not strict JSON: fall back to a per-object regex */ }
    if (items) {
      for (const it of items) if (it && typeof it === "object") push(it.hiRes || it.large);
    } else {
      for (const obj of gallery.split(/\},\s*\{/)) push(/"hiRes"\s*:\s*"(https:[^"]+)"/.exec(obj)?.[1] ?? /"large"\s*:\s*"(https:[^"]+)"/.exec(obj)?.[1]);
    }
    if (out.length) return out.slice(0, MAX_IMAGES);
  }
  // 2. Main image element (dynamic-image JSON keys, then hi-res attributes).
  for (const sel of ["#landingImage", "#imgBlkFront", "#ebooksImgBlkFront", "#main-image", "#imgTagWrapperId img", "#imageBlock img"]) {
    const el = $(sel).first();
    if (!el.length) continue;
    const dyn = el.attr("data-a-dynamic-image");
    if (dyn) {
      try { for (const k of Object.keys(JSON.parse(dyn) as Record<string, unknown>)) push(k); } catch { /* malformed attribute */ }
    }
    push(el.attr("data-old-hires") || el.attr("src"));
    if (out.length) break;
  }
  if (!out.length) push($('meta[property="og:image"]').attr("content"));
  return out.slice(0, MAX_IMAGES);
}

function parseBrand($: CheerioAPI, specs: Record<string, string>): string | null {
  for (const k of ["Brand", "Marque", "Marke", "Marca", "Merk", "Märke", "Marka", "Brand Name"]) {
    if (specs[k]) return specs[k]!.slice(0, 120);
  }
  const byline = clean($("#bylineInfo").first().text());
  if (!byline) return null;
  const visit = /^(?:visit the|visitez la boutique|besuche den|visita lo store di|visita la tienda de)\s+(.+?)(?:\s+(?:store|boutique|-store|store di))?$/i.exec(byline);
  if (visit) return visit[1]!.replace(/\s+(Store|Boutique)$/i, "").slice(0, 120);
  const colon = byline.split(/[:：]/);
  return clean(colon.length > 1 ? colon.slice(1).join(":") : byline).slice(0, 120) || null;
}

/** Extracts a product from an Amazon product-page HTML document. Throws `not_found` when it is not a product page. */
export function parseAmazonHtml(html: string, asin: string, marketplace: MarketplaceCode): AmazonProductData {
  if (/validateCaptcha|api-services-support@amazon\.com|Robot Check/i.test(html) && !/id=["']productTitle["']/.test(html)) {
    throw new ImportError(502, "blocked", "Amazon asked for a captcha. Please try again in a minute.");
  }
  const $ = load(html);
  const title = clean($("#productTitle").first().text()) || clean($("#ebooksProductTitle").first().text()) || clean($('meta[name="title"]').attr("content"));
  if (!title) throw new ImportError(404, "not_found", "No Amazon product was found for that link or ASIN in this marketplace.");

  const bulletPoints: string[] = [];
  $("#feature-bullets ul li span.a-list-item, #featurebullets_feature_div li span.a-list-item").each((_, el) => {
    const t = clean($(el).text());
    if (t.length > 5 && !/make sure this fits|assurez-vous|stellen sie sicher/i.test(t) && !bulletPoints.includes(t) && bulletPoints.length < MAX_BULLETS) bulletPoints.push(t.slice(0, 400));
  });

  const specs: Record<string, string> = {};
  $("#productOverview_feature_div tr, #poExpander tr").each((_, el) => {
    const cells = $(el).find("td");
    if (cells.length >= 2) addSpec(specs, $(cells[0]).text(), $(cells[1]).text());
  });
  $("#productDetails_techSpec_section_1 tr, #productDetails_techSpec_section_2 tr, #productDetails_detailBullets_sections1 tr, .prodDetTable tr").each((_, el) => {
    addSpec(specs, $(el).find("th").first().text(), $(el).find("td").first().text());
  });
  $("#detailBullets_feature_div li").each((_, el) => {
    const text = clean($(el).text());
    const i = text.indexOf(":");
    if (i > 0) addSpec(specs, text.slice(0, i), text.slice(i + 1));
  });

  const ratingText = $("#acrPopover").attr("title") || clean($("#acrPopover .a-icon-alt").first().text());
  const ratingNum = ratingText ? Number.parseFloat(ratingText.replace(",", ".")) : Number.NaN;
  const countText = clean($("#acrCustomerReviewText").first().text()).replace(/[^\d]/g, "");

  const categoryPath: string[] = [];
  $("#wayfinding-breadcrumbs_feature_div ul li a").each((_, el) => {
    const t = clean($(el).text());
    if (t) categoryPath.push(t);
  });

  const descEl = $("#productDescription").first();
  const description = descEl.length ? splitDescription(blockText($, descEl), specs) : null;

  return {
    asin,
    marketplace,
    url: productUrl(asin, marketplace),
    title: title.slice(0, 400),
    brand: parseBrand($, specs),
    priceLabel: parsePrice($),
    bulletPoints,
    description: description ? description.slice(0, 2000) : null,
    specs,
    images: parseImages($, html),
    rating: Number.isFinite(ratingNum) && ratingNum >= 0 && ratingNum <= 5 ? ratingNum : null,
    reviewCount: countText ? Number.parseInt(countText, 10) : null,
    categoryPath: categoryPath.slice(0, 6),
    histogram: parseHistogram($),
    reviews: parseReviews($),
  };
}

/**
 * Downloads the product page: through ScraperAPI when SCRAPER_API_KEY is set (residential proxies, avoids Amazon's
 * bot wall), otherwise a direct browser-like request. Only ever requests the canonical `www.amazon.<tld>/dp/<ASIN>` URL.
 */
export async function scrapeAmazonProduct(
  asin: string,
  marketplace: MarketplaceCode,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ data: AmazonProductData; source: ImportSource }> {
  const target = productUrl(asin, marketplace);
  const key = env.SCRAPER_API_KEY?.trim();
  let res: Response;
  let source: ImportSource;
  try {
    if (key) {
      source = "SCRAPER_API";
      const u = new URL("https://api.scraperapi.com/");
      u.searchParams.set("api_key", key);
      u.searchParams.set("url", target);
      res = await fetchImpl(u, { signal: AbortSignal.timeout(70_000) });
    } else {
      source = "DIRECT";
      res = await fetchImpl(target, {
        signal: AbortSignal.timeout(15_000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          "Accept-Language": `${MARKETPLACES[marketplace].lang},en;q=0.8`,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
    }
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ImportError(504, timeout ? "timeout" : "fetch_failed", timeout ? "Amazon took too long to respond. Please try again." : "Could not reach Amazon. Please try again.");
  }
  if (res.status === 404) throw new ImportError(404, "not_found", "No Amazon product was found for that link or ASIN in this marketplace.");
  if (key && (res.status === 401 || res.status === 403)) throw new ImportError(502, "scraper_auth", "The scraping service rejected the request (check SCRAPER_API_KEY or its credits).");
  if (res.status === 429) throw new ImportError(429, "scraper_rate_limited", "The scraping service is busy. Please try again shortly.");
  if (!res.ok) throw new ImportError(502, "fetch_failed", `Amazon returned HTTP ${res.status}. Please try again.`);
  const html = await res.text();
  return { data: parseAmazonHtml(html, asin, marketplace), source };
}
