"use client";

import { ShieldCheck, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/en";
import { VerdictDial } from "@/components/ui/VerdictDial";

export interface BuyerVerdictData {
  source: string;
  url: string | null;
  rating: number | null;
  ratingCount: number | null;
  histogram: Record<"1" | "2" | "3" | "4" | "5", number> | null;
  insight: {
    verdict: "BUY" | "CONSIDER" | "AVOID"; score: number; summary: string; pros: string[]; cons: string[]; whoFor: string | null;
    confidence: "LOW" | "MEDIUM" | "HIGH"; reviewsRead: number; provider: "GEMINI" | "GROQ" | "RULES"; generatedAt: string;
    /** Set when this platform's own reviews are blended into the score. */
    platformReviews?: number;
    /** AI notes from the product details, used when no review text exists. */
    details?: { good: string[]; check: string[]; whoFor: string | null };
  } | null;
  fetchedAt: string;
}

const tone = { BUY: "bg-success-bg text-success", CONSIDER: "bg-warning-bg text-warning", AVOID: "bg-danger-bg text-danger" } as const;

/**
 * "What Amazon buyers say": the marketplace rating snapshot and the AI buyer verdict built from those reviews at import.
 * Written by the platform, never by the seller (the label says so); always shown when the product has the data.
 */
export function BuyerVerdictCard({ data }: { data: BuyerVerdictData | null | undefined }) {
  const t = useT();
  if (!data || (data.rating === null && !data.insight)) return null;
  const i = data.insight;
  const date = data.fetchedAt.slice(0, 10);
  return (
    <section aria-labelledby="bv-h" data-testid="buyer-verdict" className="mt-6 rounded-lg bg-surface p-4 shadow-sm first:mt-0 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="bv-h" className="text-xl font-semibold">{t("bv.title", { source: data.source })}</h2>
      </div>
      {i && (
        <div className="mt-3 flex items-center gap-4">
          <VerdictDial score={i.score} className="h-20 w-20 text-2xl" />
          <span className={`rounded-full px-4 py-1.5 text-base font-bold ${tone[i.verdict]}`}>{t(`bv.verdict.${i.verdict}` as MessageKey)} · {i.score}/10</span>
        </div>
      )}

      {data.rating !== null && (
        <div className="mt-3 flex flex-wrap items-start gap-6">
          <div>
            <p className="text-3xl font-bold tabular-nums">{data.rating.toFixed(1)}<span className="text-base font-medium text-text-muted"> / 5</span></p>
            <p className="text-sm text-text-muted">{t("bv.ratings", { count: (data.ratingCount ?? 0).toLocaleString("en-US") })}</p>
          </div>
          {data.histogram && (
            <ul className="min-w-[200px] flex-1 space-y-1" aria-label={t("bv.histogram")}>
              {(["5", "4", "3", "2", "1"] as const).map((s) => (
                <li key={s} className="flex items-center gap-2 text-xs">
                  <span className="w-8 tabular-nums">{s} ★</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-bg-subtle"><span className="block h-full rounded-full bg-star" style={{ width: `${data.histogram![s]}%` }} /></span>
                  <span className="w-9 text-right tabular-nums text-text-muted">{data.histogram![s]}%</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {i && (
        <div className="mt-4 space-y-3">
          <p className="max-w-reading">{i.summary}</p>
          {(i.pros.length > 0 || i.cons.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {i.pros.length > 0 && (
                <div><h3 className="flex items-center gap-1.5 text-sm font-semibold text-success"><ThumbsUp size={15} aria-hidden="true" />{t("bv.pros")}</h3>
                  <ul className="mt-1 space-y-1 text-sm">{i.pros.map((x) => <li key={x}>+ {x}</li>)}</ul></div>
              )}
              {i.cons.length > 0 && (
                <div><h3 className="flex items-center gap-1.5 text-sm font-semibold text-danger"><ThumbsDown size={15} aria-hidden="true" />{t("bv.cons")}</h3>
                  <ul className="mt-1 space-y-1 text-sm">{i.cons.map((x) => <li key={x}>− {x}</li>)}</ul></div>
              )}
            </div>
          )}
          {i.details && (
            <div className="rounded-md border border-border p-3">
              <p className="text-xs font-semibold text-text-muted">{t("bv.details.note")}</p>
              <div className="mt-2 grid gap-4 sm:grid-cols-2">
                {i.details.good.length > 0 && (
                  <div><h3 className="text-sm font-semibold text-success">{t("bv.details.good")}</h3>
                    <ul className="mt-1 space-y-1 text-sm">{i.details.good.map((x) => <li key={x}>+ {x}</li>)}</ul></div>
                )}
                {i.details.check.length > 0 && (
                  <div><h3 className="text-sm font-semibold text-warning">{t("bv.details.check")}</h3>
                    <ul className="mt-1 space-y-1 text-sm">{i.details.check.map((x) => <li key={x}>• {x}</li>)}</ul></div>
                )}
              </div>
              {i.details.whoFor && <p className="mt-2 text-sm"><span className="font-semibold">{t("bv.whoFor")}</span> {i.details.whoFor}</p>}
            </div>
          )}
          {i.whoFor && <p className="text-sm"><span className="font-semibold">{t("bv.whoFor")}</span> {i.whoFor}</p>}
          <p className="text-xs text-text-muted">{t(`bv.confidence.${i.confidence}` as MessageKey)}{i.confidence === "LOW" && ` ${t("bv.lowData")}`}</p>
          {!!i.platformReviews && <p className="text-xs font-semibold text-text">{t("bv.blended", { count: i.platformReviews })}</p>}
        </div>
      )}

      <p className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3 text-xs text-text-muted">
        {i && i.provider !== "RULES" ? <Sparkles size={13} aria-hidden="true" /> : <ShieldCheck size={13} aria-hidden="true" />}
        {i && i.provider !== "RULES" ? t("bv.footerAi", { count: i.reviewsRead, source: data.source, date }) : t("bv.footerRules", { source: data.source, date })}
        {" "}{t("bv.notSeller")}
      </p>
    </section>
  );
}
