import { AMAZON_IMAGE_HOSTS } from "./hosts";

/** Amazon marketplaces a seller can import from. `domain` is the storefront host without "www.". */
export const MARKETPLACES = {
  US: { domain: "amazon.com", label: "United States", lang: "en-US" },
  UK: { domain: "amazon.co.uk", label: "United Kingdom", lang: "en-GB" },
  CA: { domain: "amazon.ca", label: "Canada", lang: "en-CA" },
  DE: { domain: "amazon.de", label: "Germany", lang: "de-DE" },
  FR: { domain: "amazon.fr", label: "France", lang: "fr-FR" },
  IT: { domain: "amazon.it", label: "Italy", lang: "it-IT" },
  ES: { domain: "amazon.es", label: "Spain", lang: "es-ES" },
  NL: { domain: "amazon.nl", label: "Netherlands", lang: "nl-NL" },
  SE: { domain: "amazon.se", label: "Sweden", lang: "sv-SE" },
  PL: { domain: "amazon.pl", label: "Poland", lang: "pl-PL" },
  BE: { domain: "amazon.com.be", label: "Belgium", lang: "fr-BE" },
  IN: { domain: "amazon.in", label: "India", lang: "en-IN" },
  AE: { domain: "amazon.ae", label: "United Arab Emirates", lang: "en-AE" },
  SA: { domain: "amazon.sa", label: "Saudi Arabia", lang: "en-SA" },
  AU: { domain: "amazon.com.au", label: "Australia", lang: "en-AU" },
  JP: { domain: "amazon.co.jp", label: "Japan", lang: "ja-JP" },
  MX: { domain: "amazon.com.mx", label: "Mexico", lang: "es-MX" },
  BR: { domain: "amazon.com.br", label: "Brazil", lang: "pt-BR" },
  TR: { domain: "amazon.com.tr", label: "Türkiye", lang: "tr-TR" },
  SG: { domain: "amazon.sg", label: "Singapore", lang: "en-SG" },
} as const;

export type MarketplaceCode = keyof typeof MARKETPLACES;
export const MARKETPLACE_CODES = Object.keys(MARKETPLACES) as MarketplaceCode[];

export const isMarketplaceCode = (v: unknown): v is MarketplaceCode => typeof v === "string" && v in MARKETPLACES;

/** Amazon short-link hosts (redirect to a storefront product page). */
const SHORT_HOSTS = new Set(["amzn.to", "a.co", "amzn.eu", "amzn.asia", "amzn.in"]);

const ASIN_RE = /^(B[0-9A-Z]{9}|\d{9}[\dX])$/;
const PATH_ASIN_RE = /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN|o\/ASIN|product)\/([0-9A-Z]{10})(?:[/?#]|$)/i;

/** Maps a storefront host (www./smile./m. prefixes allowed) to its marketplace, or null when it is not Amazon. */
export function marketplaceForHost(host: string): MarketplaceCode | null {
  const h = host.toLowerCase().replace(/^(www|smile|m)\./, "");
  for (const code of MARKETPLACE_CODES) if (MARKETPLACES[code].domain === h) return code;
  return null;
}

export type ParsedInput =
  | { kind: "asin"; asin: string; marketplace: MarketplaceCode | null }
  | { kind: "short"; url: URL }
  | { kind: "invalid"; reason: "empty" | "not_amazon" | "no_asin" };

/** Accepts a bare ASIN/ISBN-10, an Amazon product URL (any marketplace) or an Amazon short link. Never fetches. */
export function parseAmazonInput(raw: string): ParsedInput {
  const input = raw.trim();
  if (!input) return { kind: "invalid", reason: "empty" };
  const upper = input.toUpperCase();
  if (ASIN_RE.test(upper)) return { kind: "asin", asin: upper, marketplace: null };

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return { kind: "invalid", reason: "not_amazon" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { kind: "invalid", reason: "not_amazon" };
  const host = url.hostname.toLowerCase();
  if (SHORT_HOSTS.has(host)) return { kind: "short", url };
  const marketplace = marketplaceForHost(host);
  if (!marketplace) return { kind: "invalid", reason: "not_amazon" };
  const m = PATH_ASIN_RE.exec(url.pathname) ?? PATH_ASIN_RE.exec(decodeURIComponent(url.pathname));
  if (!m) return { kind: "invalid", reason: "no_asin" };
  return { kind: "asin", asin: m[1]!.toUpperCase(), marketplace };
}

/**
 * Follows an Amazon short link hop by hop (redirect: "manual") and only ever requests Amazon short-link or storefront
 * hosts over HTTPS, so a crafted link can never make the server fetch an internal or third-party address (SSRF).
 */
export async function resolveShortLink(start: URL, fetchImpl: typeof fetch = fetch): Promise<ParsedInput> {
  let current = new URL(start.toString());
  current.protocol = "https:";
  for (let hop = 0; hop < 5; hop++) {
    const host = current.hostname.toLowerCase();
    if (marketplaceForHost(host)) return parseAmazonInput(current.toString());
    if (!SHORT_HOSTS.has(host)) return { kind: "invalid", reason: "not_amazon" };
    const res = await fetchImpl(current.toString(), { method: "GET", redirect: "manual", signal: AbortSignal.timeout(8000) });
    const location = res.headers.get("location");
    await res.body?.cancel().catch(() => undefined);
    if (!location || res.status < 300 || res.status >= 400) return { kind: "invalid", reason: "no_asin" };
    current = new URL(location, current);
    if (current.protocol !== "https:") current.protocol = "https:";
  }
  return { kind: "invalid", reason: "no_asin" };
}

export const productUrl = (asin: string, marketplace: MarketplaceCode) => `https://www.${MARKETPLACES[marketplace].domain}/dp/${asin}`;

/** Adds (or replaces) the Amazon Associates `tag` query parameter. */
export function withPartnerTag(url: string, tag: string | null | undefined): string {
  if (!tag) return url;
  const u = new URL(url);
  u.searchParams.set("tag", tag);
  return u.toString();
}

const IMAGE_HOST_SET: ReadonlySet<string> = new Set(AMAZON_IMAGE_HOSTS);

/** True only for HTTPS URLs on Amazon's image CDN: the server downloads nothing else on a seller's behalf. */
export function isAmazonImageUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 600) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && IMAGE_HOST_SET.has(u.hostname.toLowerCase()) && !u.username && !u.password && !u.port;
  } catch {
    return false;
  }
}

/** Strips Amazon's size/crop modifiers (`._AC_SX679_.jpg` → `.jpg`) to get the full-resolution original. */
export function fullSizeImage(url: string): string {
  return url.replace(/\._[A-Za-z0-9_,.-]+_(?=\.(?:jpe?g|png|webp|gif)$)/i, "");
}
