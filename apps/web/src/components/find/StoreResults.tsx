import Link from "next/link";
import { headers } from "next/headers";
import { ExternalLink } from "lucide-react";
import { db } from "@/server/db";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { hasAffiliateTag, withAffiliateTag } from "@/server/pricing";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { filterItems, searchStore, SORTS, type Sort, type Store } from "@/server/find/store-search";
import { getT } from "@/i18n/server";
import { StoreBadge } from "@/components/ui/StoreBadge";
import { CompareButton } from "@/components/find/ComparePick";
import { systemClock } from "@rp/core";
import type { MessageKey } from "@/i18n/en";

const select = "h-10 rounded-md border border-border bg-surface px-2 text-sm text-text";

/** Products of one store for the search, shown inside the platform. Streams in after our own results. */
export async function StoreResults({ q, sort, minStars, maxPrice, store = "amazon" }: { q: string; sort?: string; minStars: number; maxPrice: number; store?: Store }) {
  const t = await getT();
  const request = new Request("http://internal/find", { headers: await headers() });
  const result = await searchStore(db, store, q, { allow: () => limitStoreSearch(hashIp(ipOf(request))) })
    .catch(() => ({ items: [], fetchedAt: null, unavailable: "error" as const }));
  if (result.items.length === 0) {
    return <p role="status" className="mt-2 text-sm text-text-muted">{t("unavailable" in result && result.unavailable ? "find.results.unavailable" : "find.results.none")}</p>;
  }

  const order: Sort = (SORTS as readonly string[]).includes(sort ?? "") ? (sort as Sort) : "best";
  const items = filterItems(result.items, { sort: order, minStars, maxPrice });
  const tags = await effectiveAffiliateTags(db).catch(() => new Map<string, string>());
  // Every card opens a page inside the platform.
  const inside = store === "amazon";
  const name = inside ? "Amazon" : "Walmart";
  const hours = result.fetchedAt ? Math.floor((systemClock.now().getTime() - result.fetchedAt.getTime()) / 3600_000) : 0;
  const detail = (id: string) => (inside ? `/find/${id}` : `/find/walmart/${id}?q=${encodeURIComponent(q)}`);
  const cards = items.map((i) => ({ ...i, buy: inside ? withAffiliateTag(`https://www.amazon.com/dp/${i.asin}`, tags) : i.url! }));

  return (
    <>
      <form action="/find" className="mt-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="q" value={q} />
        {!inside && <input type="hidden" name="store" value={store} />}
        <select name="sort" defaultValue={order} aria-label={t("find.results.sort")} className={select}>
          {SORTS.map((s) => <option key={s} value={s}>{t(`find.results.sort.${s}` as MessageKey)}</option>)}
        </select>
        <select name="stars" defaultValue={String(minStars || "")} aria-label={t("find.results.stars")} className={select}>
          <option value="">{t("find.results.stars")}</option>
          {[4.5, 4, 3].map((s) => <option key={s} value={s}>{s}★ +</option>)}
        </select>
        <input name="max" type="number" min={1} step={1} defaultValue={maxPrice || ""} placeholder={t("find.results.max")} aria-label={t("find.results.max")} className={`${select} w-32`} />
        <button type="submit" className="apx-btn-soft inline-flex min-h-10 items-center px-4 text-sm">{t("find.results.apply")}</button>
        <span className="ml-auto text-xs text-text-muted">{hours < 1 ? t("find.results.fresh") : t("find.results.age", { hours })}</span>
      </form>
      {cards.length === 0 && <p className="mt-3 text-sm text-text-muted">{t("find.results.filtered")}</p>}
      <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {cards.map((i) => (
          <li key={i.asin} className="flex flex-col rounded-lg bg-surface p-3 shadow-sm">
            {/* Remote store image (allowed by the CSP); we do not copy it. */}
            <span className="relative block">
              <StoreBadge store={name} className="absolute left-2 top-2" />
              {i.image ? <img src={i.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-40 w-full rounded-md bg-white object-contain" /> : <span className="block h-40 rounded-md bg-bg-subtle" />}
            </span>
            <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-text-muted">
              <span className="sr-only">{name}</span>
              {i.bestSeller && <span className="rounded-full bg-warning-bg px-2 py-0.5 text-warning">{t("find.results.best")}</span>}
            </span>
            <h3 className="mt-1 line-clamp-3 text-sm text-text"><Link href={detail(i.asin)} prefetch={false} className="hover:text-link">{i.title}</Link></h3>
            {i.stars !== null && <p className="mt-1 text-sm"><span className="text-star" aria-hidden="true">★</span> {i.stars.toFixed(1)}{i.reviews !== null && <span className="text-text-muted"> ({i.reviews.toLocaleString("en-US")})</span>}</p>}
            {i.priceLabel && <p className="mt-0.5 text-base font-bold text-text">{i.priceLabel}</p>}
            {i.bought && <p className="text-xs text-text-muted">{i.bought}</p>}
            <span className="mt-auto flex flex-wrap gap-2 pt-3">
              <Link href={detail(i.asin)} prefetch={false} className="apx-btn apx-btn-pill inline-flex min-h-10 items-center px-4 text-sm">{t("find.results.details")}</Link>
              <CompareButton pick={{ store, id: i.asin, q }} labels={{ add: t("find.pick.add"), added: t("find.pick.added") }} />
              <a href={i.buy} target="_blank" rel="sponsored nofollow noopener noreferrer" className="apx-btn-soft inline-flex min-h-10 items-center gap-1.5 px-4 text-sm">
                {inside ? t("find.results.buy") : t("find.results.buyAt", { store: name })}<ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              </a>
            </span>
          </li>
        ))}
      </ul>
      {cards.some((i) => hasAffiliateTag(i.buy, tags)) && <p className="mt-3 text-xs text-text-muted">{t("find.stores.affiliate")}</p>}
    </>
  );
}
