const HOSTS: [RegExp, string][] = [[/(^|\.)(amazon\.[a-z.]{2,6}|amzn\.to|a\.co)$/, "Amazon"], [/(^|\.)ebay\.[a-z.]{2,6}$/, "eBay"], [/(^|\.)walmart\.(com|ca)$/, "Walmart"]];

/** Store name for a buy link; null for other shops and bad links. */
export function storeName(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return HOSTS.find(([re]) => re.test(host))?.[1] ?? null;
  } catch {
    return null;
  }
}