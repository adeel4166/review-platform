import { headers } from "next/headers";
import { ExternalLink } from "lucide-react";
import { db } from "@/server/db";
import { hashIp, ipOf, limitStoreSearch } from "@/server/ratelimit";
import { compareTerm, matchModel, searchStore } from "@/server/find/store-search";
import { getT } from "@/i18n/server";
import { StoreBadge } from "@/components/ui/StoreBadge";

/** Walmart offers next to an Amazon product. Rendered only after the visitor asks, so it costs nothing otherwise. */
export async function WalmartCompare({ product }: { product: { brand: string | null; title: string; specs: [string, string][]; priceLabel: string | null } }) {
  const t = await getT();
  const request = new Request("http://internal/find", { headers: await headers() });
  const { term, model } = compareTerm(product);
  const result = await searchStore(db, "walmart", term, { allow: () => limitStoreSearch(hashIp(ipOf(request))) })
    .catch(() => ({ items: [], fetchedAt: null, unavailable: "error" as const }));
  if (result.items.length === 0) {
    return <p role="status" className="mt-2 text-sm text-text-muted">{t("unavailable" in result && result.unavailable ? "find.results.unavailable" : "find.results.none")}</p>;
  }
  const items = matchModel(result.items, model).slice(0, 4);
  return (
    <>
      <p className="mt-1 text-sm text-text-muted">{t("find.compare.note")}{product.priceLabel ? ` ${t("find.compare.amazon", { price: product.priceLabel })}` : ""}</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.asin} className="flex gap-3 rounded-md border border-border p-3">
            {i.image && <img src={i.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-20 w-20 shrink-0 rounded-md bg-white object-contain" />}
            <div className="min-w-0 text-sm">
              <p className="flex flex-wrap items-center gap-1.5"><StoreBadge store="Walmart" /><span className="text-xs font-semibold text-text-muted">{i.sameModel ? t("find.compare.same") : t("find.compare.similar")}</span></p>
              <p className="mt-1 line-clamp-2 text-text">{i.title}</p>
              <p className="mt-1">
                {i.priceLabel && <span className="font-bold text-text">{i.priceLabel}</span>}
                {i.stars !== null && <span className="ml-2"><span className="text-star" aria-hidden="true">★</span> {i.stars.toFixed(1)}{i.reviews !== null && <span className="text-text-muted"> ({i.reviews.toLocaleString("en-US")})</span>}</span>}
              </p>
              <a href={i.url} target="_blank" rel="sponsored nofollow noopener noreferrer" className="mt-1 inline-flex min-h-10 items-center gap-1.5 font-semibold text-link">
                {t("find.results.buyAt", { store: "Walmart" })}<ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              </a>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}