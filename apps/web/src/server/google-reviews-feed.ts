import { timingSafeEqual } from "node:crypto";
import type { Db } from "./db";
import { parseAmazonInput } from "./product-import/amazon";

/**
 * Google Product Ratings feed (Merchant Center "Product reviews", schema 2.3): every published review of an active product,
 * with the product identifiers Google matches on (GTIN, MPN + brand, ASIN from an Amazon buy link). Fetched on a schedule by
 * Merchant Center from `/api/feeds/google-product-reviews?token=…`; off unless GOOGLE_REVIEWS_FEED_TOKEN is set.
 */
export const FEED_LIMIT = 50_000;

export function feedTokenOk(given: string | null, env: Record<string, string | undefined> = process.env): boolean {
  const want = env.GOOGLE_REVIEWS_FEED_TOKEN?.trim();
  if (!want || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Drops characters XML 1.0 forbids (control chars other than tab/newline/CR), then escapes markup. */
const xmlSafe = (s: string) =>
  Array.from(s).filter((c) => { const n = c.codePointAt(0) ?? 0; return n === 9 || n === 10 || n === 13 || (n >= 32 && n !== 0xfffe && n !== 0xffff); }).join("");
const esc = (s: string) =>
  xmlSafe(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface FeedReview {
  id: string;
  rating: number;
  title: string;
  body: string;
  publishedAt: Date | null;
  editedAt: Date | null;
  author: { displayName: string };
  product: { slug: string; name: string; brandName: string | null; gtin: string | null; mpn: string | null; purchaseUrl: string | null };
}

export async function loadFeedReviews(db: Db): Promise<FeedReview[]> {
  return db.review.findMany({
    where: { status: "PUBLISHED", deletedAt: null, publishedAt: { not: null }, product: { status: "ACTIVE" }, author: { status: "ACTIVE" } },
    orderBy: { publishedAt: "desc" },
    take: FEED_LIMIT,
    select: {
      id: true, rating: true, title: true, body: true, publishedAt: true, editedAt: true,
      author: { select: { displayName: true } },
      product: { select: { slug: true, name: true, brandName: true, gtin: true, mpn: true, purchaseUrl: true } },
    },
  });
}

function productXml(p: FeedReview["product"], origin: string): string {
  const ids: string[] = [];
  if (p.gtin) ids.push(`<gtins><gtin>${esc(p.gtin)}</gtin></gtins>`);
  if (p.mpn) ids.push(`<mpns><mpn>${esc(p.mpn)}</mpn></mpns>`);
  if (p.brandName) ids.push(`<brands><brand>${esc(p.brandName)}</brand></brands>`);
  const amazon = p.purchaseUrl ? parseAmazonInput(p.purchaseUrl) : null;
  if (amazon?.kind === "asin") ids.push(`<asins><asin>${esc(amazon.asin)}</asin></asins>`);
  return `<product>${ids.length ? `<product_ids>${ids.join("")}</product_ids>` : ""}<product_name>${esc(p.name)}</product_name><product_url>${esc(`${origin}/products/${encodeURIComponent(p.slug)}`)}</product_url></product>`;
}

/** The feed document. Reviewer names are the public display names already shown on the site; no emails or ids. */
export function buildGoogleReviewsFeed(reviews: FeedReview[], origin: string, publisher: string): string {
  const items = reviews.map((r) => {
    const url = `${origin}/products/${encodeURIComponent(r.product.slug)}#rv-${r.id}`;
    const ts = (r.editedAt ?? r.publishedAt ?? new Date(0)).toISOString();
    return `<review><review_id>${esc(r.id)}</review_id><reviewer><name>${esc(r.author.displayName || "Anonymous")}</name></reviewer>`
      + `<review_timestamp>${ts}</review_timestamp>${r.title ? `<title>${esc(r.title)}</title>` : ""}<content>${esc(r.body)}</content>`
      + `<review_url type="singleton">${esc(url)}</review_url><ratings><overall min="1" max="5">${Math.min(5, Math.max(1, r.rating))}</overall></ratings>`
      + `<products>${productXml(r.product, origin)}</products><is_spam>false</is_spam></review>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.google.com/shopping/reviews/schema/product/2.3/product_reviews.xsd">`
    + `<version>2.3</version><publisher><name>${esc(publisher)}</name><favicon>${esc(`${origin}/favicon.ico`)}</favicon></publisher>`
    + `<reviews>${items.join("\n")}</reviews></feed>\n`;
}
