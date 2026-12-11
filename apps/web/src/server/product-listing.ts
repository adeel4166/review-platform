/** Product listing helpers shared by the seller form, the create/edit routes and the app API. */

/** Digits only (scanners and spreadsheets add spaces and dashes). */
export const normalizeGtin = (raw: string) => raw.replace(/[\s-]/g, "");

/** GTIN-8/12/13/14 (EAN, UPC) with a valid GS1 check digit. */
export function isValidGtin(v: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(v)) return false;
  const digits = [...v].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export interface ListingInput {
  name: string;
  description: string;
  photos: number;
  specs: number;
  price: boolean;
  buyLink: boolean;
  category: boolean;
  gtin: boolean;
}

export interface QualityCheck { key: "name" | "description" | "photos" | "specs" | "price" | "buyLink" | "category" | "gtin"; ok: boolean; weight: number }

/**
 * Listing quality score (0–100), like the marketplace listing-quality dashboards: complete listings convert better and match
 * search and Google feeds better. Pure; the form shows the checklist live.
 */
export function listingQuality(l: ListingInput): { score: number; checks: QualityCheck[] } {
  const checks: QualityCheck[] = [
    { key: "name", ok: l.name.trim().length >= 15 && l.name.trim().length <= 120, weight: 15 },
    { key: "description", ok: l.description.trim().length >= 200, weight: 20 },
    { key: "photos", ok: l.photos >= 3, weight: 20 },
    { key: "specs", ok: l.specs >= 5, weight: 10 },
    { key: "price", ok: l.price, weight: 10 },
    { key: "buyLink", ok: l.buyLink, weight: 10 },
    { key: "category", ok: l.category, weight: 5 },
    { key: "gtin", ok: l.gtin, weight: 10 },
  ];
  return { score: checks.reduce((s, c) => s + (c.ok ? c.weight : 0), 0), checks };
}
