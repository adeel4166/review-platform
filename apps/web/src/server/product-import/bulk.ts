import { parseAmazonInput, type MarketplaceCode } from "./amazon";

/** Products one bulk run may handle. Each one is a separate Amazon fetch (+ AI), so the page works through them in small steps. */
export const BULK_MAX = 100;

export interface BulkEntry {
  /** What the admin typed (ASIN, product link or short link): sent to the import as is. */
  input: string;
  /** Stable id for the row: marketplace + ASIN, or the short link itself. */
  key: string;
  asin: string | null;
}

export interface BulkParse {
  entries: BulkEntry[];
  /** Entries dropped because the same product was listed twice. */
  duplicates: number;
  /** Pieces of text that are not an ASIN or an Amazon link. */
  invalid: string[];
  /** More than BULK_MAX products were pasted: the rest was left out. */
  truncated: boolean;
}

const HEADER_WORDS = new Set(["asin", "asins", "url", "urls", "link", "links", "product", "products"]);

/**
 * Turns pasted text (one ASIN or link per line, or a CSV with an ASIN/link column) into import rows. Splits on whitespace, commas
 * and semicolons; a bare ASIN uses `defaultMarketplace` for its key, a full link names its own storefront. Never fetches anything.
 */
export function parseBulkList(text: string, defaultMarketplace: MarketplaceCode): BulkParse {
  const seen = new Set<string>();
  const entries: BulkEntry[] = [];
  const invalid: string[] = [];
  let duplicates = 0;
  let truncated = false;
  for (const raw of text.split(/[\s,;]+/)) {
    const token = raw.trim().replace(/^["']+|["']+$/g, "");
    if (!token || HEADER_WORDS.has(token.toLowerCase())) continue;
    const p = parseAmazonInput(token);
    let key: string;
    let asin: string | null = null;
    if (p.kind === "asin") { asin = p.asin; key = `${p.marketplace ?? defaultMarketplace}:${p.asin}`; }
    else if (p.kind === "short") key = p.url.toString();
    else { invalid.push(token.slice(0, 80)); continue; }
    if (seen.has(key)) { duplicates++; continue; }
    if (entries.length >= BULK_MAX) { truncated = true; continue; }
    seen.add(key);
    entries.push({ input: token, key, asin });
  }
  return { entries, duplicates, invalid, truncated };
}
