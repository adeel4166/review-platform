import Link from "next/link";
import { Camera, Star } from "lucide-react";
import type { MessageKey } from "@/i18n/en";
import { getT } from "@/i18n/server";

export type ReviewSort = "recent" | "helpful" | "high" | "low";
export interface ReviewListState { page: number; verified: boolean; sort: ReviewSort; stars: number | null; media: boolean }

/** `label` is the English fallback; the UI renders the `reviews.sort.<key>` message in the request language. */
export const REVIEW_SORTS: readonly { key: ReviewSort; label: string }[] = [
  { key: "recent", label: "Most recent" },
  { key: "helpful", label: "Most helpful" },
  { key: "high", label: "Highest rating" },
  { key: "low", label: "Lowest rating" },
];

/** Reads ?sort=&stars=&media=1&verified=1&page= with safe defaults (anything unknown falls back). */
export function parseReviewListState(sp: { page?: string; verified?: string; sort?: string; stars?: string; media?: string }): ReviewListState {
  const page = Math.max(1, Math.min(10_000, parseInt(sp.page ?? "1", 10) || 1));
  const sort = (REVIEW_SORTS.some((s) => s.key === sp.sort) ? sp.sort : "recent") as ReviewSort;
  const n = parseInt(sp.stars ?? "", 10);
  return { page, verified: sp.verified === "1", sort, stars: n >= 1 && n <= 5 ? n : null, media: sp.media === "1" };
}

/** URL for a list state; page resets to 1 whenever a filter or the sort changes (callers pass page explicitly for pagination). */
export function reviewListHref(base: string, s: ReviewListState): string {
  const q = new URLSearchParams();
  if (s.sort !== "recent") q.set("sort", s.sort);
  if (s.stars) q.set("stars", String(s.stars));
  if (s.media) q.set("media", "1");
  if (s.verified) q.set("verified", "1");
  if (s.page > 1) q.set("page", String(s.page));
  const str = q.toString();
  return `${base}${str ? `?${str}` : ""}`;
}

const chip = "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors";
const on = `${chip} bg-primary text-on-primary`;
const off = `${chip} bg-surface text-text shadow-sm hover:bg-bg-subtle`;

/**
 * Sort + star/photo filters for a product's reviews (Sprint 2). Plain links (no JS needed); the active option carries
 * aria-current so screen readers announce it. Filters never hide that other reviews exist: "All ratings" is always one click away.
 */
export async function ReviewListControls({ base, state, histogram }: { base: string; state: ReviewListState; histogram?: Record<string, number> | null }) {
  const t = await getT();
  const go = (patch: Partial<ReviewListState>) => reviewListHref(base, { ...state, page: 1, ...patch }) + "#reviews";
  return (
    <div className="space-y-3" role="group" aria-label={t("reviews.controls.label")}>
      <nav aria-label={t("reviews.sort.label")} className="flex flex-wrap gap-2">
        {REVIEW_SORTS.map((s) => (
          <Link key={s.key} href={go({ sort: s.key })} scroll={false} aria-current={state.sort === s.key ? "true" : undefined} className={state.sort === s.key ? on : off}>
            {t(`reviews.sort.${s.key}` as MessageKey)}
          </Link>
        ))}
      </nav>
      <nav aria-label={t("reviews.filter.label")} className="flex flex-wrap gap-2">
        <Link href={go({ stars: null })} scroll={false} aria-current={state.stars === null ? "true" : undefined} className={state.stars === null ? on : off}>{t("reviews.filter.all")}</Link>
        {[5, 4, 3, 2, 1].map((n) => {
          const count = histogram?.[String(n)] ?? null;
          return (
            // Name in sr-only text, not aria-label: the visible "5★1" is not part of "5 star reviews (1)" (axe label-content-name-mismatch).
            <Link key={n} href={go({ stars: n })} scroll={false} aria-current={state.stars === n ? "true" : undefined} className={state.stars === n ? on : off}>
              <span aria-hidden="true" className="contents">{n}<Star className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />{count != null ? <span className="opacity-70">{count}</span> : null}</span>
              <span className="sr-only">{count != null ? t("reviews.filter.starsCount", { n, count }) : t("reviews.filter.stars", { n })}</span>
            </Link>
          );
        })}
        <Link href={go({ media: !state.media })} scroll={false} aria-current={state.media ? "true" : undefined} className={state.media ? on : off}>
          <Camera aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.8} />{t("reviews.filter.withPhotos")}
        </Link>
      </nav>
    </div>
  );
}
