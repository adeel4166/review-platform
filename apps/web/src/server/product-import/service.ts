import { systemClock } from "@rp/core";
import type { PrismaClient } from "@rp/db";
import { parseAmazonInput, productUrl, resolveShortLink, withPartnerTag, type MarketplaceCode } from "./amazon";
import { generateListing } from "./ai";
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
}

interface Deps {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

/** Final description: AI overview + highlights, or Amazon's own bullets/description when no AI answered. */
function composeDescription(p: AmazonProductData, overview: string | null, highlights: string[]): string {
  const bullets = (highlights.length ? highlights : p.bulletPoints).slice(0, 6).map((b) => `• ${b}`);
  const intro = overview ?? p.description ?? "";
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
  if (used >= settings.sellerDailyLimit) {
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
    if (settings.aiEnhanceEnabled) {
      const geminiUsed = await db.productImportLog.count({ where: { aiProvider: "GEMINI", createdAt: { gte: since } } });
      const ai = await generateListing(p, { geminiAllowed: geminiUsed < settings.geminiDailyLimit, env: deps.env, fetchImpl: deps.fetchImpl });
      aiProvider = ai.provider;
      listing = ai.listing;
    }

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
