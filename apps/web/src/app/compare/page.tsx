import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import { Check } from "lucide-react";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { type MessageKey } from "@/i18n/en";
import { getT } from "@/i18n/server";
import type { T } from "@/i18n/format";
import { compare } from "@/server/compare";
import { compareAdvice, compareFacts, pickWinner, usefulSpec, type CompareFacts } from "@/server/compare-advice";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { differs, mergeSpecKeys, specValue } from "@/server/compare-specs";
import { Stars } from "@/components/Stars";
import { TrustBand } from "@/components/TrustBand";
import { ProductThumb, type ProductImageData } from "@/components/ui/ProductCard";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("compare.h1")} · ${t("app.name")}` };
}

type Item = { id: string; unavailable?: true; slug?: string; name?: string; primaryImage?: ProductImageData | null; ratingAverage?: number | null; ratingCount?: number; verifiedRatingAverage?: number | null; verifiedRatingCount?: number; verifiedShare?: number; lowSample?: boolean; histogramPct?: Record<string, number>; specs?: Record<string, unknown>; sellerBand?: string | null; best?: string[]; mergedFrom?: string };
type Row = { key: string; label: string; strong?: boolean; render: (i: Item) => ReactNode; best?: Set<string> };

const fmt = (t: T, v: number | null | undefined) => (v === null || v === undefined ? t("compare.none") : v.toFixed(1));
/** Ids holding the highest value (ties all win); nothing is "best" unless at least two products have a value to compare. */
function topIds(items: Item[], pick: (i: Item) => number | null | undefined): Set<string> {
  const vals = items.filter((i) => !i.unavailable).map((i) => [i.id, pick(i)] as const).filter((e): e is readonly [string, number] => typeof e[1] === "number");
  if (vals.length < 2) return new Set();
  const max = Math.max(...vals.map((e) => e[1]));
  return new Set(vals.filter((e) => e[1] === max).map((e) => e[0]));
}
const BestMark = ({ label }: { label: string }) => <span data-testid="best" className="ml-2 inline-flex items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 text-xs font-semibold text-success"><Check size={12} strokeWidth={2} aria-hidden="true" />{label}</span>;
const Cell = ({ i, best, bestLabel, children }: { i: Item; best?: Set<string>; bestLabel: string; children: ReactNode }) => i.unavailable ? <>—</> : (
  <span className={best?.has(i.id) ? "rounded-md bg-success-bg/60 px-1.5 py-0.5" : undefined}>{children}{best?.has(i.id) && <BestMark label={bestLabel} />}</span>
);

/** AI's plain-words advice; streams in so the table never waits for it. */
async function AiAdvice({ items }: { items: Parameters<typeof compareAdvice>[1] }) {
  const t = await getT();
  const request = new Request("http://internal/compare", { headers: await headers() });
  const advice = await compareAdvice(db, items, { allow: () => limitStoreSearch(hashIp(ipOf(request))) }).catch(() => null);
  if (!advice) return null;
  return (
    <section aria-labelledby="ai-h" className="mt-4 rounded-lg bg-surface p-4 shadow-sm md:p-5">
      <h2 id="ai-h" className="text-lg font-bold text-text">{t("cmp.ai")}</h2>
      <p className="mt-1 text-sm text-text">{advice.summary}</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((i) => advice.pickIf[i.id] ? <li key={i.id} className="rounded-md border border-border p-3 text-sm"><span className="block font-semibold text-text">{i.name}</span>{advice.pickIf[i.id]}</li> : null)}
      </ul>
      <p className="mt-2 text-xs text-text-muted">{t("cmp.ai.note")}</p>
    </section>
  );
}

/** 05 comparison (V3-02): 2-4 products from cached aggregates. Desktop = table with sticky image headers; mobile = swipeable snap cards. "Best" is text + icon, never colour alone. */
export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string | string[]; diff?: string }> }) {
  const t = await getT();
  const sp = await searchParams;
  const raw = sp.ids;
  const diffOnly = sp.diff === "1";
  const ids = (Array.isArray(raw) ? raw.join(",") : raw ?? "");
  let data: { items: Item[]; categoriesDiffer: boolean } | null = null, errorKey: MessageKey | null = null;
  try { data = (await compare(db, ids, undefined, getImageResolver())) as { items: Item[]; categoriesDiffer: boolean }; }
  catch (e) { const c = (e as { code?: string }).code; errorKey = c === "compare_duplicate" ? "compare.err.duplicate" : "compare.err.size"; }
  const items = data?.items ?? [];
  const live = items.filter((i) => !i.unavailable);
  const diffHref = `/compare?${new URLSearchParams({ ids, ...(diffOnly ? {} : { diff: "1" }) }).toString()}`;
  const tags = await effectiveAffiliateTags(db).catch(() => new Map<string, string>());
  const facts = await compareFacts(db, live.map((i) => i.id), tags).catch(() => new Map<string, CompareFacts>());
  const allSpecs = mergeSpecKeys([...new Set(items.flatMap((i) => Object.keys(i.specs ?? {})))])
    .filter((r) => usefulSpec(r.label) && (!diffOnly || differs(live.map((i) => specValue(i.specs, r)))));
  // Key differences: only rows most shoppers can actually compare (two or more values, not all the same).
  const keySpecs = allSpecs.filter((r) => {
    const v = live.map((i) => specValue(i.specs, r)).filter((x): x is string => x !== null);
    return v.length >= 2 && differs(v) && v.every((x) => x.length <= 60);
  }).slice(0, 8);
  const f = (i: Item) => facts.get(i.id);
  const winner = pickWinner([...facts.values()]);
  const winnerItem = winner ? live.find((i) => i.id === winner.id) : undefined;
  const bestScore = topIds(items, (i) => f(i)?.score);
  const bestRating = topIds(items.filter((i) => !i.lowSample || f(i)?.ratingSource), (i) => f(i)?.rating);
  const anyOurs = live.some((i) => (i.ratingCount ?? 0) > 0);
  const anyVerified = live.some((i) => typeof i.verifiedRatingAverage === "number");
  const anyPrice = [...facts.values()].some((x) => x.price);
  const points = (list: string[] | undefined, mark: string) => list?.length
    ? <ul className="space-y-1 text-sm">{list.map((x) => <li key={x}>{mark} {x}</li>)}</ul>
    : <span className="text-text-muted">—</span>;
  const rows: Row[] = [
    { key: "score", label: t("cmp.score"), strong: true, best: bestScore, render: (i) => {
      const s = f(i)?.score;
      return <Cell i={i} best={bestScore} bestLabel={t("compare.best")}>{s == null ? <span className="text-text-muted">—</span> : <span className="text-xl font-bold tabular-nums">{s.toFixed(1)}<span className="text-sm text-text-muted">/10</span></span>}</Cell>;
    } },
    { key: "rating", label: t("compare.rating"), strong: true, best: bestRating, render: (i) => {
      const x = f(i);
      return <Cell i={i} best={bestRating} bestLabel={t("compare.best")}>{x?.rating == null ? <span className="text-text-muted">{t("products.noRatings")}</span> : <><Stars value={x.rating} /> {x.rating.toFixed(1)} <span className="text-text-muted">({x.ratingCount.toLocaleString("en-US")}{x.ratingSource ? ` · ${x.ratingSource}` : ""})</span></>}</Cell>;
    } },
    ...(anyOurs ? [{ key: "ours", label: t("cmp.ours"), render: (i: Item) => (i.ratingCount ?? 0) === 0 ? <span className="text-text-muted">{t("products.noRatings")}</span> : <>{fmt(t, i.ratingAverage)} <span className="text-text-muted">({t("products.reviews", { count: i.ratingCount ?? 0 })})</span>{i.lowSample && <span className="block text-sm" data-testid="low-sample">{t("compare.lowSample")}</span>}</> }] : []),
    ...(anyVerified ? [{ key: "verified", label: t("compare.verified"), render: (i: Item) => `${fmt(t, i.verifiedRatingAverage)} · ${t("compare.verifiedShare", { pct: i.verifiedShare ?? 0 })}` }] : []),
    ...(anyPrice ? [{ key: "price", label: t("cmp.price"), strong: true, render: (i: Item) => f(i)?.price ?? <span className="text-text-muted">{t("product.priceAtStore")}</span> }] : []),
    { key: "good", label: t("bv.details.good"), strong: true, render: (i) => points(f(i)?.good, "+") },
    { key: "check", label: t("bv.details.check"), strong: true, render: (i) => points(f(i)?.check, "•") },
    ...keySpecs.map((r): Row => ({ key: `spec:${r.canon}`, label: r.label, render: (i) => specValue(i.specs, r) ?? "—" })),
    { key: "buy", label: t("cmp.buy"), render: (i) => {
      const x = f(i);
      return x?.buyUrl ? <a href={x.buyUrl} target="_blank" rel="sponsored nofollow noopener noreferrer" className="apx-btn apx-btn-pill inline-flex min-h-10 items-center px-4 text-sm">{x.store ? t("find.results.buyAt", { store: x.store }) : t("find.results.buy")}</a> : "—";
    } },
  ];
  const nameOf = (i: Item) => i.unavailable ? t("compare.unavailable") : <Link className="text-link underline" href={`/products/${i.slug}`}>{i.name}</Link>;
  return (
    <main className="mx-auto max-w-content px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <h1 className="text-2xl font-bold leading-tight md:text-3xl">{t("compare.h1")}</h1>
      {errorKey ? <p role="alert" className="mt-3">{t(errorKey)} <Link className="text-link underline" href="/products">{t("nav.products")}</Link></p> : (
        <>
          {data?.categoriesDiffer && <p role="note" className="mt-3">{t("compare.differ")}</p>}
          {winnerItem && winner && (
            <section aria-labelledby="pick-h" className="mt-4 rounded-lg bg-success-bg p-4 md:p-5">
              <h2 id="pick-h" className="text-sm font-bold uppercase tracking-wide text-success">{t("cmp.pick")}</h2>
              <p className="mt-1 text-lg font-bold text-text">{winnerItem.name}</p>
              <p className="text-sm text-text">{t("cmp.pick.why", { score: winner.score!.toFixed(1) })}</p>
            </section>
          )}
          {live.length >= 2 && (
            <Suspense fallback={<p role="status" className="mt-4 text-sm text-text-muted">{t("cmp.ai.loading")}</p>}>
              <AiAdvice items={live.flatMap((i) => (facts.has(i.id) ? [{ id: i.id, name: i.name ?? "", specs: i.specs ?? null, facts: facts.get(i.id)! }] : []))} />
            </Suspense>
          )}
          {live.length >= 2 && <p className="mt-3"><Link href={diffHref} className="apx-btn-soft inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold" aria-pressed={diffOnly}>{diffOnly ? t("compare.showAll") : t("compare.diffOnly")}</Link></p>}
          {/* Desktop / tablet: real table; header row sticks under the site header while the page scrolls. */}
          <div className="mt-4 hidden rounded-lg bg-surface shadow-sm md:block">
            <table className="w-full text-left">
              <caption className="sr-only">{t("compare.caption")}</caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky top-[3.75rem] z-10 rounded-tl-lg bg-surface p-3"><span className="sr-only">{t("compare.caption")}</span></th>
                  {items.map((i) => (
                    <th key={i.id} scope="col" className="sticky top-[3.75rem] z-10 w-1/4 border-b border-border bg-surface p-3 align-top font-semibold">
                      {!i.unavailable && <div className="mb-2 w-24"><ProductThumb name={i.name ?? ""} image={i.primaryImage} sizes="96px" /></div>}
                      {nameOf(i)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-border">
                    <th scope="row" className={`w-44 min-w-36 p-3 align-top ${r.strong ? "font-medium" : "font-normal text-text-muted"}`}>{r.label}</th>
                    {items.map((i) => <td key={i.id} className="p-3">{i.unavailable ? "—" : r.render(i)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile: one card per product, swipe sideways (scroll-snap); focusable so keyboard users can scroll it too. */}
          <p className="mt-3 text-sm text-text-muted md:hidden">{t("compare.swipeHint")}</p>
          <div role="region" aria-label={t("compare.h1")} tabIndex={0} data-testid="compare-swipe" className="-mx-4 mt-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 md:hidden">
            {items.map((i) => (
              <section key={i.id} aria-label={i.unavailable ? t("compare.unavailable") : i.name} className="w-[82%] max-w-sm shrink-0 snap-center rounded-lg bg-surface p-4 shadow-sm">
                {!i.unavailable && <div className="mx-auto mb-3 w-32"><ProductThumb name={i.name ?? ""} image={i.primaryImage} sizes="128px" /></div>}
                <h2 className="font-semibold">{nameOf(i)}</h2>
                <dl className="mt-3 divide-y divide-border">
                  {rows.map((r) => <div key={r.key} className="py-2"><dt className="text-sm text-text-muted">{r.label}</dt><dd>{i.unavailable ? "—" : r.render(i)}</dd></div>)}
                </dl>
              </section>
            ))}
          </div>
          {[...facts.values()].some((x) => x.fromDetails) && <p className="mt-3 text-xs text-text-muted">{t("bv.details.note")}</p>}
          {allSpecs.length > 0 && (
            <details className="mt-4 rounded-lg bg-surface p-4 shadow-sm">
              <summary className="min-h-11 cursor-pointer text-sm font-semibold text-link">{t("cmp.all")}</summary>
              <div className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {live.map((i) => (
                  <div key={i.id} className="min-w-0">
                    <p className="text-sm font-bold text-text">{i.name}</p>
                    {i.sellerBand && <p className="mt-2 text-sm"><TrustBand band={i.sellerBand} /></p>}
                    <dl className="mt-2 divide-y divide-border text-sm">
                      {allSpecs.map((r) => { const v = specValue(i.specs, r); return v === null ? null : <div key={r.canon} className="py-1.5"><dt className="text-text-muted">{r.label}</dt><dd className="break-words">{v}</dd></div>; })}
                    </dl>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </main>
  );
}
