import { marketplaceForHost } from "./product-import/amazon";

const hostOf = (url: string | null | undefined): URL | null => {
  if (!url) return null;
  try { return new URL(url); } catch { return null; }
};

/** True when the buy link points at an Amazon storefront. */
export function isAmazonLink(url: string | null | undefined): boolean {
  const u = hostOf(url);
  return !!u && marketplaceForHost(u.hostname) !== null;
}

/**
 * Our own Associates tags per Amazon storefront, from env `AFFILIATE_AMAZON_TAGS="amazon.com=tag-20,amazon.co.uk=tag-21"`.
 * Keys are the storefront domain (with or without "www."); malformed pairs are skipped.
 */
export function affiliateTags(env: Record<string, string | undefined> = process.env): Map<string, string> {
  const out = new Map<string, string>();
  for (const pair of (env.AFFILIATE_AMAZON_TAGS ?? "").split(",")) {
    const [d, t] = pair.split("=", 2).map((s) => s?.trim() ?? "");
    if (d && t && /^[A-Za-z0-9._-]{1,64}$/.test(t)) out.set(d.toLowerCase().replace(/^www\./, ""), t);
  }
  return out;
}

/**
 * The outbound buy URL we redirect to: an Amazon link without a tag gets our tag for that storefront; a seller's own tag is never
 * replaced, and other stores are untouched.
 */
/** Tags come from the environment (a plain record) or, already merged with the admin's own, as a domain -> tag map. */
export type TagSource = Record<string, string | undefined> | ReadonlyMap<string, string>;
const tagMap = (s: TagSource): ReadonlyMap<string, string> => (s instanceof Map ? s : affiliateTags(s as Record<string, string | undefined>));

export function withAffiliateTag(url: string, source: TagSource = process.env): string {
  const u = hostOf(url);
  if (!u || marketplaceForHost(u.hostname) === null || u.searchParams.get("tag")) return url;
  const tag = tagMap(source).get(u.hostname.toLowerCase().replace(/^(www|smile|m)\./, ""));
  if (!tag) return url;
  u.searchParams.set("tag", tag);
  return u.toString();
}

/** True when the buy link (after our own tag is added) carries an Associates tag, i.e. a purchase can earn a commission (FTC 16 CFR 255 / CMA disclosure needed). */
export function hasAffiliateTag(url: string | null | undefined, source: TagSource = process.env): boolean {
  const u = hostOf(url ? withAffiliateTag(url, source) : url);
  return !!u && marketplaceForHost(u.hostname) !== null && !!u.searchParams.get("tag");
}

/**
 * The price we may show publicly. Amazon Associates rules only allow Amazon prices that come live from their API and are refreshed
 * within 24 hours; our stored label is a one-off snapshot, so Amazon links never show it ("check price on Amazon" instead).
 * Every other store shows the seller's label, dated by `priceUpdatedAt`.
 */
export function publicPrice(p: { priceLabel: string | null; purchaseUrl: string | null }): string | null {
  if (!p.priceLabel) return null;
  return isAmazonLink(p.purchaseUrl) ? null : p.priceLabel;
}
