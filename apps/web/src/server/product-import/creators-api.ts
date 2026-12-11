import { systemClock } from "@rp/core";
import { MARKETPLACES, fullSizeImage, isAmazonImageUrl, productUrl, type MarketplaceCode } from "./amazon";
import { ImportError, type AmazonProductData } from "./types";

/**
 * Minimal client for the official Amazon Creators API (the successor of PA-API 5), same protocol as the
 * `@amzn/creatorsapi-nodejs-sdk` used by Bokasha: OAuth2 client-credentials token, then POST /catalog/v1/getItems.
 * Credentials are env-only, per marketplace: `<CC>_AMAZON_CREDENTIAL_ID`, `<CC>_AMAZON_CREDENTIAL_SECRET`,
 * `<CC>_AMAZON_CREDENTIAL_VERSION` (default 3.2) and `<CC>_AMAZON_PARTNER_TAG` (e.g. FR_AMAZON_*).
 */
const API_BASE = "https://creatorsapi.amazon";

const TOKEN_ENDPOINTS: Record<string, string> = {
  "2.1": "https://creatorsapi.auth.us-east-1.amazoncognito.com/oauth2/token",
  "2.2": "https://creatorsapi.auth.eu-south-2.amazoncognito.com/oauth2/token",
  "2.3": "https://creatorsapi.auth.us-west-2.amazoncognito.com/oauth2/token",
  "3.1": "https://api.amazon.com/auth/o2/token",
  "3.2": "https://api.amazon.co.uk/auth/o2/token",
  "3.3": "https://api.amazon.co.jp/auth/o2/token",
};

const FULL_RESOURCES = [
  "itemInfo.title",
  "itemInfo.features",
  "itemInfo.byLineInfo",
  "itemInfo.productInfo",
  "itemInfo.manufactureInfo",
  "itemInfo.technicalInfo",
  "itemInfo.classifications",
  "images.primary.large",
  "images.variants.large",
  "offersV2.listings.price",
  "customerReviews.count",
  "customerReviews.starRating",
  "browseNodeInfo.browseNodes",
];
/** The resource set Bokasha runs in production; used when an account is not entitled to the full set. */
const BASIC_RESOURCES = ["itemInfo.title", "itemInfo.features", "images.primary.large"];

export interface CreatorsCredentials {
  credentialId: string;
  credentialSecret: string;
  version: string;
  partnerTag: string | null;
}

const isPlaceholder = (v: string) => /^your_|_here$|^changeme$/i.test(v);

/** Reads a marketplace's credentials from env; null unless id + secret are set (placeholders count as unset). */
export function creatorsCredentials(marketplace: MarketplaceCode, env: Record<string, string | undefined> = process.env): CreatorsCredentials | null {
  const id = env[`${marketplace}_AMAZON_CREDENTIAL_ID`]?.trim();
  const secret = env[`${marketplace}_AMAZON_CREDENTIAL_SECRET`]?.trim();
  if (!id || !secret || isPlaceholder(id) || isPlaceholder(secret)) return null;
  const version = env[`${marketplace}_AMAZON_CREDENTIAL_VERSION`]?.trim() || "3.2";
  return { credentialId: id, credentialSecret: secret, version, partnerTag: env[`${marketplace}_AMAZON_PARTNER_TAG`]?.trim() || null };
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();
/** Marketplaces whose Associates account Amazon reported as `AssociateNotEligible`, until this epoch ms. */
const notEligibleUntil = new Map<MarketplaceCode, number>();
const NOT_ELIGIBLE_TTL_MS = 60 * 60 * 1000;

async function accessToken(c: CreatorsCredentials, fetchImpl: typeof fetch): Promise<string> {
  const cacheKey = `${c.version}:${c.credentialId}`;
  const hit = tokenCache.get(cacheKey);
  if (hit && systemClock.now().getTime() < hit.expiresAt) return hit.token;
  const endpoint = TOKEN_ENDPOINTS[c.version];
  if (!endpoint) throw new ImportError(500, "api_config", `Unsupported Creators API credential version ${c.version}.`);
  const lwa = c.version.startsWith("3.");
  const fields = { grant_type: "client_credentials", client_id: c.credentialId, client_secret: c.credentialSecret, scope: lwa ? "creatorsapi::default" : "creatorsapi/default" };
  const res = await fetchImpl(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": lwa ? "application/json" : "application/x-www-form-urlencoded" },
    body: lwa ? JSON.stringify(fields) : new URLSearchParams(fields).toString(),
  });
  const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!res.ok || !body?.access_token) throw new ImportError(502, "api_auth", "Amazon Creators API rejected the credentials.");
  const ttl = Math.max(60, (body.expires_in ?? 3600) - 30) * 1000;
  tokenCache.set(cacheKey, { token: body.access_token, expiresAt: systemClock.now().getTime() + ttl });
  return body.access_token;
}

type Attr = { displayValue?: unknown; displayValues?: unknown[]; label?: string; unit?: string };
type ApiItem = {
  asin?: string;
  detailPageURL?: string;
  itemInfo?: {
    title?: Attr;
    features?: Attr;
    byLineInfo?: { brand?: Attr; manufacturer?: Attr };
    [group: string]: unknown;
  };
  images?: { primary?: { large?: { url?: string } }; variants?: { large?: { url?: string } }[] };
  offersV2?: { listings?: { price?: { money?: { displayAmount?: string } } }[] };
  customerReviews?: { count?: number; starRating?: { value?: number } };
  browseNodeInfo?: { browseNodes?: { displayName?: string; contextFreeName?: string }[] };
};

const attrText = (a: Attr | undefined): string | null => {
  if (!a) return null;
  if (Array.isArray(a.displayValues)) return a.displayValues.map(String).filter(Boolean).join(", ") || null;
  if (a.displayValue === undefined || a.displayValue === null || a.displayValue === "") return null;
  return `${String(a.displayValue)}${a.unit ? ` ${a.unit}` : ""}`;
};

/** Flattens itemInfo groups (productInfo, manufactureInfo, technicalInfo, classifications) into label → value specs. */
function flattenSpecs(info: ApiItem["itemInfo"]): Record<string, string> {
  const specs: Record<string, string> = {};
  for (const group of ["manufactureInfo", "productInfo", "technicalInfo", "classifications"]) {
    const g = info?.[group];
    if (!g || typeof g !== "object") continue;
    for (const [field, value] of Object.entries(g)) {
      if (!value || typeof value !== "object") continue;
      const direct = value as Attr;
      if ("label" in direct || "displayValue" in direct || "displayValues" in direct) {
        const v = attrText(direct);
        if (v && typeof v === "string" && v.length <= 300 && !/^(true|false)$/i.test(v)) specs[(direct.label || field).slice(0, 80)] = v;
        continue;
      }
      for (const [sub, nested] of Object.entries(value as Record<string, Attr | undefined>)) {
        if (!nested || typeof nested !== "object") continue;
        const v = attrText(nested);
        if (v && v.length <= 300) specs[(nested.label || sub).slice(0, 80)] = v;
      }
    }
    if (Object.keys(specs).length >= 30) break;
  }
  return specs;
}

async function getItems(asin: string, marketplace: MarketplaceCode, c: CreatorsCredentials, partnerTag: string, resources: string[], fetchImpl: typeof fetch) {
  const token = await accessToken(c, fetchImpl);
  return fetchImpl(`${API_BASE}/catalog/v1/getItems`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Authorization: c.version.startsWith("3.") ? `Bearer ${token}` : `Bearer ${token}, Version ${c.version}`,
      "x-marketplace": `www.${MARKETPLACES[marketplace].domain}`,
    },
    body: JSON.stringify({ partnerTag, itemIds: [asin], resources }),
  });
}

/** Fetches one item through the official API. Throws ImportError on any failure so the caller can fall back to scraping. */
export async function fetchFromCreatorsApi(
  asin: string,
  marketplace: MarketplaceCode,
  c: CreatorsCredentials,
  partnerTag: string,
  fetchImpl: typeof fetch = fetch,
): Promise<AmazonProductData> {
  if ((notEligibleUntil.get(marketplace) ?? 0) > systemClock.now().getTime()) {
    throw new ImportError(502, "api_not_eligible", "This Amazon Associates account is not yet eligible for the Creators API.");
  }
  let res: Response;
  try {
    res = await getItems(asin, marketplace, c, partnerTag, FULL_RESOURCES, fetchImpl);
    // 400 = a resource this account is not entitled to: retry with the minimal set.
    if (res.status === 400) res = await getItems(asin, marketplace, c, partnerTag, BASIC_RESOURCES, fetchImpl);
  } catch (e) {
    if (e instanceof ImportError) throw e;
    throw new ImportError(504, "api_unreachable", "Amazon Creators API did not respond.");
  }
  if (res.status === 401 || res.status === 403) {
    const reason = ((await res.json().catch(() => null)) as { reason?: string } | null)?.reason;
    if (reason === "AssociateNotEligible") {
      // Valid credentials, but Amazon has not unlocked the API for this Associates account yet (sales threshold).
      // Skip the call for an hour so every import goes straight to the scraper instead of paying a wasted round trip.
      notEligibleUntil.set(marketplace, systemClock.now().getTime() + NOT_ELIGIBLE_TTL_MS);
      throw new ImportError(502, "api_not_eligible", "This Amazon Associates account is not yet eligible for the Creators API.");
    }
    tokenCache.clear();
    throw new ImportError(502, "api_auth", "Amazon Creators API rejected the credentials.");
  }
  if (res.status === 429) throw new ImportError(429, "api_throttled", "Amazon Creators API is throttling requests.");
  if (!res.ok) throw new ImportError(502, "api_error", `Amazon Creators API returned HTTP ${res.status}.`);
  const body = (await res.json().catch(() => null)) as { itemsResult?: { items?: ApiItem[] } } | null;
  const item = body?.itemsResult?.items?.[0];
  const title = attrText(item?.itemInfo?.title);
  if (!item || !title) throw new ImportError(404, "not_found", "No Amazon product was found for that ASIN in this marketplace.");

  const images: string[] = [];
  for (const u of [item.images?.primary?.large?.url, ...(item.images?.variants ?? []).map((v) => v.large?.url)]) {
    const full = u ? fullSizeImage(u) : null;
    if (full && isAmazonImageUrl(full) && !images.includes(full)) images.push(full);
  }
  const features = item.itemInfo?.features?.displayValues;
  const rating = item.customerReviews?.starRating?.value;
  const node = item.browseNodeInfo?.browseNodes?.[0];
  return {
    asin,
    marketplace,
    url: productUrl(asin, marketplace),
    title: title.slice(0, 400),
    brand: attrText(item.itemInfo?.byLineInfo?.brand) ?? attrText(item.itemInfo?.byLineInfo?.manufacturer),
    priceLabel: item.offersV2?.listings?.[0]?.price?.money?.displayAmount?.slice(0, 40) ?? null,
    bulletPoints: Array.isArray(features) ? features.map(String).filter((s) => s.length > 5).slice(0, 10) : [],
    description: null,
    specs: flattenSpecs(item.itemInfo),
    images: images.slice(0, 8),
    rating: typeof rating === "number" && rating >= 0 && rating <= 5 ? rating : null,
    reviewCount: typeof item.customerReviews?.count === "number" ? item.customerReviews.count : null,
    histogram: null,
    reviews: [],
    categoryPath: [node?.contextFreeName ?? node?.displayName].filter((s): s is string => !!s),
  };
}
