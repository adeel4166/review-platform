import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/server/db";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { pickWinner } from "@/server/compare-advice";
import { loadPicked, parsePicks, type Picked } from "@/server/find/picked";
import { AiAdvice } from "@/components/AiAdvice";
import { StoreBadge } from "@/components/ui/StoreBadge";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("compare.h1")} · ${t("app.name")}`, robots: { index: false, follow: false } };
}

/** Compare products picked from store search results (Amazon and Walmart mixed). */
export default async function StoreComparePage({ searchParams }: { searchParams: Promise<{ p?: string | string[] }> }) {
  const t = await getT();
  const picks = parsePicks((await searchParams).p);
  const tags = await effectiveAffiliateTags(db).catch(() => new Map<string, string>());
  const items = await loadPicked(db, picks, tags).catch(() => [] as Picked[]);
  const winner = pickWinner(items.map((i) => i.facts));
  const winnerItem = winner ? items.find((i) => i.id === winner.id) : undefined;
  const q = picks[0]?.q;

  return (
    <main className="mx-auto max-w-[1180px] px-3 pb-10 pt-5 sm:px-4 md:px-6 md:pt-8 lg:px-8">
      <Link href={q ? `/find?q=${encodeURIComponent(q)}` : "/find"} prefetch={false} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />{t("find.item.back")}
      </Link>
      <h1 className="text-2xl font-bold text-text md:text-3xl">{t("compare.h1")}</h1>
      {items.length < 2 ? <p role="status" className="mt-3 text-sm text-text-muted">{t("find.pick.need")}</p> : (
        <>
          {winnerItem && winner && (
            <section aria-labelledby="pick-h" className="mt-4 rounded-lg bg-success-bg p-4 md:p-5">
              <h2 id="pick-h" className="text-sm font-bold uppercase tracking-wide text-success">{t("cmp.pick")}</h2>
              <p className="mt-1 text-lg font-bold text-text">{winnerItem.name}</p>
              <p className="text-sm text-text">{t("cmp.pick.why", { score: winner.score!.toFixed(1) })}</p>
            </section>
          )}
          <Suspense fallback={<p role="status" className="mt-4 text-sm text-text-muted">{t("cmp.ai.loading")}</p>}>
            <AiAdvice items={items} />
          </Suspense>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((i) => {
              const f = i.facts;
              return (
                <li key={i.id} className={`flex flex-col rounded-lg bg-surface p-3 shadow-sm ${i.id === winner?.id ? "ring-2 ring-success" : ""}`}>
                  <span className="relative block">
                    <StoreBadge store={f.store!} className="absolute left-2 top-2" />
                    {i.image ? <img src={i.image} alt="" referrerPolicy="no-referrer" className="h-40 w-full rounded-md bg-white object-contain" /> : <span className="block h-40 rounded-md bg-bg-subtle" />}
                  </span>
                  <h2 className="mt-2 line-clamp-3 text-sm font-semibold text-text">{i.name}</h2>
                  <dl className="mt-2 space-y-1.5 text-sm">
                    <div><dt className="text-xs text-text-muted">{t("cmp.score")}</dt><dd className="text-xl font-bold tabular-nums">{f.score === null ? "—" : <>{f.score.toFixed(1)}<span className="text-sm text-text-muted">/10</span></>}</dd></div>
                    <div><dt className="text-xs text-text-muted">{t("cmp.price")}</dt><dd className="text-lg font-bold">{f.price ?? "—"}</dd></div>
                    <div><dt className="text-xs text-text-muted">{t("compare.rating")}</dt><dd>{f.rating === null ? t("products.noRatings") : <><span className="text-star" aria-hidden="true">★</span> {f.rating.toFixed(1)} <span className="text-text-muted">({f.ratingCount.toLocaleString("en-US")})</span></>}{i.bought && <span className="block text-xs text-text-muted">{i.bought}</span>}</dd></div>
                    {f.good.length > 0 && <div><dt className="text-xs font-semibold text-success">{t("bv.details.good")}</dt><dd><ul>{f.good.map((x) => <li key={x}>+ {x}</li>)}</ul></dd></div>}
                    {f.check.length > 0 && <div><dt className="text-xs font-semibold text-warning">{t("bv.details.check")}</dt><dd><ul>{f.check.map((x) => <li key={x}>• {x}</li>)}</ul></dd></div>}
                  </dl>
                  <span className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Link href={i.detailHref} prefetch={false} className="apx-btn-soft inline-flex min-h-10 items-center px-4 text-sm">{t("find.results.details")}</Link>
                    {f.buyUrl && <a href={f.buyUrl} target="_blank" rel="sponsored nofollow noopener noreferrer" className="apx-btn apx-btn-pill inline-flex min-h-10 items-center px-4 text-sm">{t("find.results.buyAt", { store: f.store! })}</a>}
                  </span>
                </li>
              );
            })}
          </ul>
          {items.some((i) => i.facts.fromDetails) && <p className="mt-3 text-xs text-text-muted">{t("bv.details.note")}</p>}
        </>
      )}
    </main>
  );
}
