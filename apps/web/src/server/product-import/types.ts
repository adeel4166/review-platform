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
}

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
