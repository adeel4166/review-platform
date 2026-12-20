import { hasAffiliateTag, withAffiliateTag, type TagSource } from "./pricing";

/** Price Finder v1: we only link to each store's own search page. Nothing is fetched or copied from the stores. */
export const STORES = [
  { id: "amazon", name: "Amazon", search: (q: string) => `https://www.amazon.com/s?k=${q}` },
  { id: "ebay", name: "eBay", search: (q: string) => `https://www.ebay.com/sch/i.html?_nkw=${q}` },
  { id: "walmart", name: "Walmart", search: (q: string) => `https://www.walmart.com/search?q=${q}` },
] as const;

export type StoreId = (typeof STORES)[number]["id"];
export const isStoreId = (v: unknown): v is StoreId => STORES.some((s) => s.id === v);

export interface StoreLink { id: StoreId; name: string; url: string; affiliate: boolean }

export function storeSearchLinks(query: string, tags: TagSource, only?: StoreId): StoreLink[] {
  const q = query.trim();
  if (!q) return [];
  return STORES.filter((s) => !only || s.id === only).map((s) => {
    const url = withAffiliateTag(s.search(encodeURIComponent(q)), tags);
    return { id: s.id, name: s.name, url, affiliate: hasAffiliateTag(url, tags) };
  });
}
