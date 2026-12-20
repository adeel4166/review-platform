import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { systemClock } from "@rp/core";
import { db } from "@/server/db";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { hasAffiliateTag, withAffiliateTag } from "@/server/pricing";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { withPlatformReviews } from "@/server/product-import/insight";
import { getStoreProduct, isAsin } from "@/server/find/item";
import { BuyBar } from "@/components/ui/BuyBar";
import { BuyerVerdictCard } from "@/components/BuyerVerdictCard";
import { getT } from "@/i18n/server";
import { WalmartCompare } from "@/components/find/WalmartCompare";
import { StoreBadge } from "@/components/ui/StoreBadge";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("find.title")} · ${t("app.name")}`, robots: { index: false, follow: false } };
}

/** One store product inside the platform: photos, facts, buy-or-not verdict. Only "Buy" leaves the site. */
export default async function StoreProductPage({ params, searchParams }: { params: Promise<{ asin: string }>; searchParams?: Promise<{ compare?: string }> }) {
  const { asin } = await params;
  const compare = (await searchParams)?.compare === "walmart";
  if (!isAsin(asin)) notFound();
  const t = await getT();
  return (
    <main className="mx-auto max-w-[1180px] px-3 pb-10 pt-5 sm:px-4 md:px-6 md:pt-8 lg:px-8">
      <Link href="/find" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />{t("find.item.back")}
      </Link>
      <Suspense fallback={<p role="status" className="mt-4 text-sm text-text-muted">{t("find.item.loading")}</p>}>
        <Item asin={asin} compare={compare} />
      </Suspense>
    </main>
  );
}

async function Item({ asin, compare }: { asin: string; compare: boolean }) {
  const t = await getT();
  const request = new Request("http://internal/find", { headers: await headers() });
  const result = await getStoreProduct(db, asin, { allow: () => limitStoreSearch(hashIp(ipOf(request))) })
    .catch(() => ({ item: null, unavailable: "error" as const }));
  if (!result.item) return <p role="status" className="mt-4 text-sm text-text-muted">{t("find.results.unavailable")}</p>;

  const p = result.item;
  const [tags, ours] = await Promise.all([
    effectiveAffiliateTags(db).catch(() => new Map<string, string>()),
    db.product.findFirst({ where: { status: "ACTIVE", purchaseUrl: { contains: asin } }, select: { slug: true, ratingAverage: true, ratingCount: true } }).catch(() => null),
  ]);
  const buy = withAffiliateTag(`https://www.amazon.com/dp/${asin}`, tags);
  const days = Math.floor((systemClock.now().getTime() - result.fetchedAt.getTime()) / 86_400_000);
  const verdict = withPlatformReviews(
    { source: "amazon.com", url: buy, rating: p.rating, ratingCount: p.ratingCount, histogram: p.histogram, insight: p.insight, fetchedAt: result.fetchedAt.toISOString() },
    ours?.ratingAverage == null ? null : Number(ours.ratingAverage), ours?.ratingCount ?? 0,
  );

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
          <StoreBadge store="Amazon" className="mb-2" />
          {p.brand && <p className="text-sm font-semibold text-text-muted">{p.brand}</p>}
          <h1 className="break-words text-xl font-bold leading-snug text-text md:text-2xl">{p.title}</h1>
          {p.rating !== null && <p className="mt-2 text-sm"><span className="text-star" aria-hidden="true">★</span> {p.rating.toFixed(1)}{p.ratingCount !== null && <span className="text-text-muted"> ({p.ratingCount.toLocaleString("en-US")})</span>}</p>}
          {p.priceLabel && <p className="mt-2 text-2xl font-bold text-text">{p.priceLabel}</p>}
          <p className="text-xs text-text-muted">{days < 1 ? t("find.item.fresh") : t("find.item.age", { days })}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href={buy} target="_blank" rel="sponsored nofollow noopener noreferrer" className="apx-btn apx-btn-pill inline-flex min-h-11 items-center gap-2 px-5 text-sm">
              {t("find.results.buy")}<ExternalLink aria-hidden="true" className="h-4 w-4" />
            </a>
            {ours && <Link href={`/products/${ours.slug}`} className="apx-btn-soft inline-flex min-h-11 items-center px-5 text-sm">{t("find.results.open")}</Link>}
          </div>
          {hasAffiliateTag(buy, tags) && <p className="mt-2 text-xs text-text-muted">{t("find.stores.affiliate")}</p>}
          {p.bullets.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-text">{p.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}
        </div>
      </section>

      <BuyBar href={buy} title={p.title} label={t("find.results.buy")} />

      <div className="mt-6"><BuyerVerdictCard data={verdict} /></div>

      <section id="compare" aria-labelledby="item-compare" className="mt-6 rounded-lg bg-surface p-4 shadow-sm md:p-6">
        <h2 id="item-compare" className="text-lg font-bold text-text">{t("find.compare.title")}</h2>
        {compare ? (
          <Suspense fallback={<p role="status" className="mt-2 text-sm text-text-muted">{t("find.results.loading")}</p>}>
            <WalmartCompare product={p} />
          </Suspense>
        ) : (
          // A plain link so nothing is fetched until the visitor asks.
          <a href={`/find/${asin}?compare=walmart#compare`} rel="nofollow" className="apx-btn-soft mt-3 inline-flex min-h-11 items-center px-5 text-sm">{t("find.compare.button")}</a>
        )}
      </section>

      {(p.description || p.specs.length > 0) && (
        <section aria-labelledby="item-details" className="mt-6 rounded-lg bg-surface p-4 shadow-sm md:p-6">
          <h2 id="item-details" className="text-lg font-bold text-text">{t("find.item.details")}</h2>
          {p.description && <p className="mt-2 max-w-reading whitespace-pre-line text-sm">{p.description}</p>}
          {p.specs.length > 0 && (
            <dl className="mt-3 grid gap-x-6 text-sm sm:grid-cols-2">
              {p.specs.map(([k, v]) => (
                <div key={k} className="flex gap-3 border-b border-border py-2"><dt className="w-2/5 shrink-0 text-text-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>
              ))}
            </dl>
          )}
        </section>
      )}
    </>
  );
}
