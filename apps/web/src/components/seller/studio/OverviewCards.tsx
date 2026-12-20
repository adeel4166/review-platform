import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, Circle, Star } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/en";
import { attentionCounts, buildChecklist, type ChecklistFacts, type StepKey } from "@/server/seller-checklist";

const card = "rounded-[26px] bg-surface p-5 shadow-sm";

/** Where each setup step is done. */
const hrefFor = (id: string, k: StepKey): string => ({
  profile: `/seller/${id}/profile`, product: `/seller/${id}?view=products`, buyLink: `/seller/${id}?view=products`,
  verify: `/seller/${id}/verification`, requests: `/seller/${id}/requests`, reply: `/seller/${id}?view=reviews`,
})[k];

/** "Set up your business": progress bar and the steps still open. Disappears once everything is done. */
export async function SetupChecklist({ sellerId, facts, canManage }: { sellerId: string; facts: ChecklistFacts; canManage: boolean }) {
  const t = await getT();
  const { steps, done, total } = buildChecklist(facts);
  const shown = steps.filter((s) => canManage || s.key !== "verify");
  if (shown.every((s) => s.done)) return null;
  const pct = Math.round((done / total) * 100);
  return (
    <section aria-labelledby="studio-check-h" className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="studio-check-h" className="text-sm font-bold text-text">{t("studio.check.title")}</h2>
        <p className="text-xs font-semibold tabular-nums text-text-muted">{t("studio.check.progress", { done, total })}</p>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("studio.check.title")} className="mt-3 h-2 overflow-hidden rounded-full bg-bg-subtle">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-4 divide-y divide-border">
        {shown.map((s) => (
          <li key={s.key}>
            {s.done ? (
              <p className="flex items-center gap-3 py-2.5 text-sm text-text-muted line-through">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-success" />{t(`studio.check.${s.key}` as MessageKey)}
              </p>
            ) : (
              <Link href={hrefFor(sellerId, s.key)} className="group flex items-center gap-3 py-2.5">
                <Circle aria-hidden="true" className="h-5 w-5 shrink-0 text-text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-text">{t(`studio.check.${s.key}` as MessageKey)}</span>
                  <span className="block text-xs text-text-muted">{t(`studio.check.${s.key}.hint` as MessageKey)}</span>
                </span>
                <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-text-muted group-hover:text-link" />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What is waiting for the business right now; each line links to where it is fixed. */
export async function NeedsAttention({ sellerId, facts }: { sellerId: string; facts: ChecklistFacts }) {
  const t = await getT();
  const a = attentionCounts(facts);
  const rows = [
    a.unanswered > 0 && { key: "u", text: t("studio.attn.unanswered", { n: a.unanswered }), href: `/seller/${sellerId}?view=reviews` },
    a.noLink > 0 && { key: "l", text: t("studio.attn.noLink", { n: a.noLink }), href: `/seller/${sellerId}?view=products` },
    a.pending > 0 && { key: "p", text: t("studio.attn.pending", { n: a.pending }), href: `/seller/${sellerId}?view=products` },
  ].filter((r): r is { key: string; text: string; href: string } => !!r);
  return (
    <section aria-labelledby="studio-attn-h" className={card}>
      <h2 id="studio-attn-h" className="text-sm font-bold text-text">{t("studio.attn.title")}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-text-muted"><CheckCircle2 aria-hidden="true" className="h-4 w-4 text-success" />{t("studio.attn.none")}</p>
      ) : (
        <ul className="mt-3 space-y-1">
          {rows.map((r) => (
            <li key={r.key}>
              <Link href={r.href} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-text hover:bg-bg-subtle">
                <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-warning" /><span className="min-w-0 flex-1">{r.text}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export interface LatestReview { id: string; rating: number; title: string | null; product: { slug: string; name: string } }

/** The five newest published reviews, a quick look before opening the full inbox. */
export async function LatestReviews({ sellerId, reviews }: { sellerId: string; reviews: LatestReview[] }) {
  const t = await getT();
  return (
    <section aria-labelledby="studio-recent-h" className={card}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="studio-recent-h" className="text-sm font-bold text-text">{t("studio.recent.title")}</h2>
        {reviews.length > 0 && <Link href={`/seller/${sellerId}?view=reviews`} className="text-xs font-semibold text-link hover:underline">{t("studio.recent.all")}</Link>}
      </div>
      {reviews.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">{t("studio.recent.empty")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {reviews.slice(0, 5).map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5">
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums text-text"><Star aria-hidden="true" className="h-4 w-4 fill-star text-star" />{r.rating}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-text">{r.title || r.product.name}</span>
                <span className="block truncate text-xs text-text-muted">{r.product.name}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
