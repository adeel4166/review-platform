import type { Db } from "./db";
import { sellerResponseStats } from "./seller-inbox";

/** What the Seller Studio overview needs to guide a new business: setup steps and things waiting for them. */
export interface ChecklistFacts {
  profile: { description: string | null; websiteUrl: string | null; contactEmail: string | null; contactPhone: string | null; whatsapp: string | null };
  products: { status: string; hasBuyLink: boolean }[];
  verified: boolean;
  requestsSent: number;
  reviews90: number;
  replied: number;
}

export type StepKey = "profile" | "product" | "buyLink" | "verify" | "requests" | "reply";
export interface Step { key: StepKey; done: boolean }

const has = (v: string | null | undefined) => !!v && v.trim().length > 0;

/** Pure: the setup steps in the order a business should do them, each marked done or not. */
export function buildChecklist(f: ChecklistFacts): { steps: Step[]; done: number; total: number } {
  const live = f.products.filter((p) => p.status === "ACTIVE");
  const steps: Step[] = [
    { key: "profile", done: has(f.profile.description) && (has(f.profile.contactEmail) || has(f.profile.contactPhone) || has(f.profile.whatsapp)) },
    { key: "product", done: live.length > 0 },
    { key: "buyLink", done: f.products.length > 0 && f.products.every((p) => p.hasBuyLink) },
    { key: "verify", done: f.verified },
    { key: "requests", done: f.requestsSent > 0 },
    // Nothing to reply to yet counts as done, so a brand-new business is not nagged about it.
    { key: "reply", done: f.reviews90 === 0 || f.replied > 0 },
  ];
  const done = steps.filter((s) => s.done).length;
  return { steps, done, total: steps.length };
}

/** Pure: counts for the "Needs attention" card. Zero entries are left out by the caller. */
export function attentionCounts(f: ChecklistFacts) {
  return {
    unanswered: Math.max(0, f.reviews90 - f.replied),
    noLink: f.products.filter((p) => p.status === "ACTIVE" && !p.hasBuyLink).length,
    pending: f.products.filter((p) => p.status === "PENDING").length,
  };
}

/** Loads what `buildChecklist` needs. Each part is separate so one slow or failing query does not blank the overview. */
export async function loadChecklistFacts(db: Db, sellerId: string, products: { status: string; purchaseUrl: string | null }[], verified: boolean): Promise<ChecklistFacts> {
  const [profile, requestsSent, stats] = await Promise.all([
    db.seller.findUnique({ where: { id: sellerId }, select: { description: true, websiteUrl: true, contactEmail: true, contactPhone: true, whatsapp: true } }),
    db.reviewRequest.count({ where: { sellerId } }).catch(() => 0),
    sellerResponseStats(db, sellerId).catch(() => null),
  ]);
  return {
    profile: profile ?? { description: null, websiteUrl: null, contactEmail: null, contactPhone: null, whatsapp: null },
    products: products.map((p) => ({ status: p.status, hasBuyLink: has(p.purchaseUrl) })),
    verified,
    requestsSent,
    reviews90: stats?.reviews90 ?? 0,
    replied: stats?.replied ?? 0,
  };
}
