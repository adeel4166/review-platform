import { systemClock } from "@rp/core";
import type { PrismaClient } from "@rp/db";
import { MARKETPLACES, parseAmazonInput, productUrl, resolveShortLink, withPartnerTag, type MarketplaceCode } from "./amazon";
import { generateListing } from "./ai";
import { buildBuyerInsight, signSnapshot, type ExternalSnapshot } from "./insight";
import { guessCategory } from "./categories";
import { creatorsCredentials, fetchFromCreatorsApi } from "./creators-api";
import { scrapeAmazonProduct } from "./scraper";
import { getImportSettings } from "./settings";
import { ImportError, type AmazonProductData, type ImportAi, type ImportDraft, type ImportSource } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ImportRequest {
  sellerId: string;
  userId: string;
  input: string;
  /** Used for bare ASINs; a full Amazon URL always wins (its domain names the marketplace). */
  marketplace: MarketplaceCode;
  /** Admin bulk import: the per-seller daily limit protects sellers from themselves, not staff filling the catalogue. */
  skipQuota?: boolean;
}

interface Deps {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

/** First sentences of a text up to `max` characters, cut at a sentence end when possible. */
export function firstSentences(text: string, max: number): string {
  const flat = text.replace(/\s*\n+\s*/g, " ").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end >= max * 0.4 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : max).trim()}…`;
}

/** Amazon bullets start with a shouted label ("POWERFUL PERFORMANCE — ..." / "【Fast】..."): keep it short and readable. */
export function tidyBullet(b: string): string {
  const m = /^[【[]?\s*([^\]】:—–-]{3,60}?)\s*[\]】:—–-]+\s*(.+)$/.exec(b);
  const label = m && m[1] === m[1]!.toUpperCase() ? m[1]!.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : null;
  const body = firstSentences(m && label ? m[2]! : b, 200);
  return label ? `${label}: ${body}` : body;
}

/**
 * Final description: AI overview + highlights, or a short intro (first sentences of Amazon's description) plus tidied
 * bullets when no AI answered. Spec rows never go here: they are in the spec table. Exported for tests.
 */
export function composeDescription(p: Pick<AmazonProductData, "bulletPoints" | "description">, overview: string | null, highlights: string[]): string {
  const bullets = (highlights.length ? highlights : p.bulletPoints.map(tidyBullet)).slice(0, 6).map((b) => `• ${b}`);
  const intro = overview ?? (p.description ? firstSentences(p.description, 450) : "");
  return [intro, bullets.join("\n")].filter(Boolean).join("\n\n").slice(0, 2000);
}

/** Amazon titles are SEO-stuffed and often longer than our 120-char limit: cut at a separator, then at a word. */
export function tidyTitle(title: string): string {
  if (title.length <= 120) return title;
  const cut = title.slice(0, 120);
  const sep = Math.max(cut.lastIndexOf(" - "), cut.lastIndexOf(" | "), cut.lastIndexOf(", "), cut.lastIndexOf(" – "));
  if (sep >= 40) return cut.slice(0, sep).trim();
  return cut.slice(0, cut.lastIndexOf(" ") > 60 ? cut.lastIndexOf(" ") : 120).trim();
}

async function fetchProduct(asin: string, marketplace: MarketplaceCode, partnerTag: string | undefined, settings: Awaited<ReturnType<typeof getImportSettings>>, deps: Required<Deps>): Promise<{ data: AmazonProductData; source: ImportSource }> {
  const creds = settings.officialApiEnabled ? creatorsCredentials(marketplace, deps.env) : null;
  const tag = partnerTag ?? creds?.partnerTag ?? undefined;
  let apiError: ImportError | null = null;
  if (creds && tag) {
    try {
      return { data: await fetchFromCreatorsApi(asin, marketplace, creds, tag, deps.fetchImpl), source: "CREATORS_API" };
    } catch (e) {
      apiError = e instanceof ImportError ? e : new ImportError(502, "api_error", "Amazon Creators API failed.");
      // A product the official catalogue does not know will not appear on the page either.
      if (apiError.code === "not_found") throw apiError;
      console.warn("product-import: creators api failed, falling back to scraper", apiError.code);
    }
  }
  if (!settings.scraperEnabled) {
    throw apiError ?? new ImportError(503, "no_source", `Importing from Amazon ${marketplace} is not available right now.`);
  }
  return scrapeAmazonProduct(asin, marketplace, deps.env, deps.fetchImpl);
}

/**
 * Seller "Import from Amazon": resolves the input to ASIN + marketplace, fetches the product (official Creators API
 * where configured, e.g. Amazon FR; ScraperAPI everywhere else and as fallback), writes listing copy with AI and
 * returns an editable draft. Nothing is published here; every attempt is logged (quota + admin activity).
 */
export async function importAmazonProduct(db: PrismaClient, req: ImportRequest, depsIn: Deps = {}): Promise<ImportDraft> {
  const deps: Required<Deps> = { env: depsIn.env ?? process.env, fetchImpl: depsIn.fetchImpl ?? fetch, now: depsIn.now ?? (() => systemClock.now()) };
  const settings = await getImportSettings(db);
  if (!settings.enabled) throw new ImportError(503, "import_disabled", "Amazon import is currently turned off by the platform team.");

  const since = new Date(deps.now().getTime() - DAY_MS);
  const used = await db.productImportLog.count({ where: { sellerId: req.sellerId, createdAt: { gte: since } } });
  if (!req.skipQuota && used >= settings.sellerDailyLimit) {
    throw new ImportError(429, "import_quota", `Daily import limit reached (${settings.sellerDailyLimit} per 24 hours). You can still add products manually.`);
  }

  let parsed = parseAmazonInput(req.input);
  if (parsed.kind === "short") {
    try {
      parsed = await resolveShortLink(parsed.url, deps.fetchImpl);
    } catch {
      throw new ImportError(400, "short_link", "That Amazon short link could not be opened. Paste the full product link instead.");
    }
  }
  if (parsed.kind !== "asin") {
    throw new ImportError(400, "invalid_input", parsed.kind === "invalid" && parsed.reason === "not_amazon"
      ? "Enter an Amazon product link (any Amazon country) or a 10-character ASIN."
      : "No ASIN found. Use a product page link (…/dp/ASIN) or the 10-character ASIN.");
  }
  const asin = parsed.asin;
  const marketplace = parsed.marketplace ?? req.marketplace;
  const partnerTag = settings.partnerTags[marketplace];

  const started = deps.now().getTime();
  let source: ImportSource | null = null;
  let aiProvider: ImportAi = "NONE";
  const log = (status: "SUCCESS" | "FAILED", errorCode: string | null) =>
    db.productImportLog
      .create({ data: { sellerId: req.sellerId, userId: req.userId, asin, marketplace, source, aiProvider, status, errorCode, durationMs: Math.max(0, deps.now().getTime() - started) } })
      .catch((e: unknown) => console.error("product-import: log write failed", e instanceof Error ? e.name : "error"));

  try {
    const fetched = await fetchProduct(asin, marketplace, partnerTag, settings, deps);
    source = fetched.source;
    const p = fetched.data;

    let listing = null;
    const geminiUsed = await db.productImportLog.count({ where: { aiProvider: "GEMINI", createdAt: { gte: since } } });
    const geminiAllowed = geminiUsed < settings.geminiDailyLimit;
    // Listing copy and the buyer verdict run side by side; the verdict is always built (rating-based when no AI answers).
    const [ai, insight] = await Promise.all([
      settings.aiEnhanceEnabled ? generateListing(p, { geminiAllowed, env: deps.env, fetchImpl: deps.fetchImpl }) : Promise.resolve(null),
      buildBuyerInsight(p, { geminiAllowed, now: deps.now(), env: deps.env, fetchImpl: deps.fetchImpl }),
    ]);
    if (ai) {
      aiProvider = ai.provider;
      listing = ai.listing;
    }
    const external: ExternalSnapshot | null = p.rating !== null || insight
      ? { source: MARKETPLACES[marketplace].domain, url: productUrl(asin, marketplace), asin, rating: p.rating, ratingCount: p.reviewCount, histogram: p.histogram, insight, fetchedAt: deps.now().toISOString() }
      : null;

    const duplicate = await db.product.findFirst({
      where: { sellerId: req.sellerId, purchaseUrl: { contains: `/dp/${asin}` } },
      select: { slug: true, name: true },
    });

    const specs: Record<string, string> = { ...(p.brand ? { Brand: p.brand } : {}), ...p.specs, ASIN: asin };
    const draft: ImportDraft = {
      asin,
      marketplace,
      purchaseUrl: settings.appendPartnerTag ? withPartnerTag(productUrl(asin, marketplace), partnerTag) : productUrl(asin, marketplace),
      name: listing?.name ?? tidyTitle(p.title),
      brand: p.brand,
      categoryName: listing?.category ?? guessCategory(p.categoryPath, p.title),
      priceLabel: p.priceLabel,
      description: composeDescription(p, listing?.overview ?? null, listing?.highlights ?? []),
      images: p.images,
      specs: Object.fromEntries(Object.entries(specs).slice(0, 30)),
      rating: p.rating,
      reviewCount: p.reviewCount,
      external,
      externalToken: external ? signSnapshot(req.sellerId, external, deps.now()) : null,
      source: fetched.source,
      aiProvider,
      duplicate,
    };
    await log("SUCCESS", null);
    return draft;
  } catch (e) {
    const err = e instanceof ImportError ? e : new ImportError(502, "import_failed", "Could not import this product. Please try again.");
    if (!(e instanceof ImportError)) console.error("product-import: unexpected failure", e instanceof Error ? e.name : "error");
    await log("FAILED", err.code);
    throw err;
  }
}
