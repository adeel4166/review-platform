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

/** True when the buy link carries an Associates tag, i.e. a purchase can earn a commission (FTC 16 CFR 255 disclosure needed). */
export function hasAffiliateTag(url: string | null | undefined): boolean {
  const u = hostOf(url);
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
