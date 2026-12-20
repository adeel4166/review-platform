import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { db } from "@/server/db";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { getStoreProduct } from "@/server/find/item";
import { fetchWalmartItem, findCachedItem, isStoreId } from "@/server/find/walmart-item";
import { BuyBar } from "@/components/ui/BuyBar";
import { BuyerVerdictCard } from "@/components/BuyerVerdictCard";
import { CompareBar, CompareButton } from "@/components/find/ComparePick";
import { StoreBadge } from "@/components/ui/StoreBadge";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("find.title")} · ${t("app.name")}`, robots: { index: false, follow: false } };
}

/** One Walmart product inside the platform; only "Buy" leaves the site. */
export default async function WalmartProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const { id } = await params;
  if (!isStoreId(id)) notFound();
  const q = String((await searchParams).q ?? "").slice(0, 100);
  const t = await getT();
  return (
    <main className="mx-auto max-w-[1180px] px-3 pb-24 pt-5 sm:px-4 md:px-6 md:pt-8 lg:px-8">
      <Link href={q ? `/find?q=${encodeURIComponent(q)}&store=walmart` : "/find"} prefetch={false} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />{t("find.item.back")}
      </Link>
      <Suspense fallback={<p role="status" className="mt-4 text-sm text-text-muted">{t("find.item.loading")}</p>}>
        <Item id={id} q={q} />
      </Suspense>
      <CompareBar labels={{ go: t("find.pick.go"), clear: t("find.pick.clear"), more: t("find.pick.more") }} />
    </main>
  );
}

async function Item({ id, q }: { id: string; q: string }) {
  const t = await getT();
  const request = new Request("http://internal/find", { headers: await headers() });
  const card = await findCachedItem(db, "walmart", q, id).catch(() => null);
  const result = await getStoreProduct(db, id, { store: "wm-item", fetcher: (x) => fetchWalmartItem(x, card), allow: () => limitStoreSearch(hashIp(ipOf(request))) })
    .catch(() => ({ item: null, unavailable: "error" as const }));
  // When the product fetch is not possible, the search row still gives a useful page.
  const p = result.item ?? (card ? { title: card.title, brand: null, priceLabel: card.priceLabel, description: null, images: card.image ? [card.image] : [], rating: card.stars, ratingCount: card.reviews, insight: null } : null);
  if (!p) return <p role="status" className="mt-4 text-sm text-text-muted">{t("find.results.unavailable")}</p>;
  const buy = card?.url ?? `https://www.walmart.com/ip/${encodeURIComponent(id)}`;

  return (
    <>
      <section className="mt-2 grid gap-6 rounded-lg bg-surface p-4 shadow-sm md:grid-cols-2 md:p-6">
        <div>
          {/* Remote store images (allowed by the CSP); we do not copy them. */}
          {p.images[0] ? <img src={p.images[0]} alt="" referrerPolicy="no-referrer" className="h-72 w-full rounded-md bg-white object-contain md:h-96" /> : <span className="block h-72 rounded-md bg-bg-subtle" />}
          {p.images.length > 1 && (
            <ul className="mt-2 flex gap-2 overflow-x-auto">
              {p.images.slice(1).map((src, n) => (
                <li key={src} className="shrink-0">
                  <a href={src} target="_blank" rel="noopener noreferrer" aria-label={t("find.item.photo", { n: n + 2 })}>
                    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-16 w-16 rounded-md border border-border bg-white object-contain" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0">
          <StoreBadge store="Walmart" className="mb-2" />
          {p.brand && <p className="text-sm font-semibold text-text-muted">{p.brand}</p>}
          <h1 className="break-words text-xl font-bold leading-snug text-text md:text-2xl">{p.title}</h1>
          {p.rating !== null && <p className="mt-2 text-sm"><span className="text-star" aria-hidden="true">★</span> {p.rating.toFixed(1)}{p.ratingCount !== null && <span className="text-text-muted"> ({p.ratingCount.toLocaleString("en-US")})</span>}</p>}
          {p.priceLabel && <p className="mt-2 text-2xl font-bold text-text">{p.priceLabel}</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            <a href={buy} target="_blank" rel="sponsored nofollow noopener noreferrer" className="apx-btn apx-btn-pill inline-flex min-h-11 items-center gap-2 px-5 text-sm">
              {t("find.results.buyAt", { store: "Walmart" })}<ExternalLink aria-hidden="true" className="h-4 w-4" />
            </a>
            {card && <CompareButton pick={{ store: "walmart", id, q }} labels={{ add: t("find.pick.add"), added: t("find.pick.added") }} />}
          </div>
          {p.description && <p className="mt-4 max-w-reading text-sm text-text">{p.description}</p>}
        </div>
      </section>
      <BuyBar href={buy} title={p.title} label={t("find.results.buy")} />
      {p.insight && result.item && (
        <div className="mt-6">
          <BuyerVerdictCard data={{ source: "walmart.com", url: buy, rating: p.rating, ratingCount: p.ratingCount, histogram: null, insight: p.insight, fetchedAt: result.fetchedAt.toISOString() }} />
        </div>
      )}
    </>
  );
}
