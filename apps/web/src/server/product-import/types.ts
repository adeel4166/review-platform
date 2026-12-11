import type { MarketplaceCode } from "./amazon";

/** Raw product facts gathered from Amazon (official API or page scrape), before any AI rewriting. */
export interface AmazonProductData {
  asin: string;
  marketplace: MarketplaceCode;
  url: string;
  title: string;
  brand: string | null;
  priceLabel: string | null;
  bulletPoints: string[];
  description: string | null;
  specs: Record<string, string>;
  images: string[];
  rating: number | null;
  reviewCount: number | null;
  categoryPath: string[];
  /** Share of ratings per star (percent, 1..5) from the page histogram; null when not shown. */
  histogram: Record<"1" | "2" | "3" | "4" | "5", number> | null;
  /** Reviews printed on the product page (top + other countries). Only AI input: never stored or republished. */
  reviews: ExternalReviewSample[];
}

export interface ExternalReviewSample { rating: number; title: string; body: string; verified: boolean }

export type ImportSource = "CREATORS_API" | "SCRAPER_API" | "DIRECT";
export type ImportAi = "GEMINI" | "GROQ" | "NONE";

/** What the seller form receives: an editable draft, nothing is published until the seller submits it. */
export interface ImportDraft {
  asin: string;
  marketplace: MarketplaceCode;
  purchaseUrl: string;
  name: string;
  brand: string | null;
  categoryName: string;
  priceLabel: string | null;
  description: string;
  images: string[];
  specs: Record<string, string>;
  rating: number | null;
  reviewCount: number | null;
  /** Amazon rating snapshot + AI buyer verdict, signed by the server (`token`). Read-only for the seller. */
  external: import("./insight").ExternalSnapshot | null;
  externalToken: string | null;
  source: ImportSource;
  aiProvider: ImportAi;
  duplicate: { slug: string; name: string } | null;
}

/** Typed failure with a stable code; the route maps it to an HTTP error. */
export class ImportError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
