import { Suspense } from "react";
import { Search } from "lucide-react";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { listProducts } from "@/server/products";
import { StoreResults } from "@/components/find/StoreResults";
import { ProductCard } from "@/components/ui/ProductCard";
import { PhotoSearch } from "@/components/find/PhotoSearch";
import { CompareBar } from "@/components/find/ComparePick";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("find.title")} · ${t("app.name")}`, robots: { index: false } };
}

type Params = Promise<Record<string, string | string[] | undefined>>;

/** Price Finder (public): our own matching products, then Amazon results, all inside the platform. */
export default async function FindPage({ searchParams }: { searchParams: Params }) {
  const raw = await searchParams;
  const one = (k: string) => String((Array.isArray(raw[k]) ? raw[k][0] : raw[k]) ?? "").trim().slice(0, 100);
  const q = one("q"), type = one("type");
  const store = one("store") === "walmart" ? "walmart" : "amazon";
  const t = await getT();

  const search = (term: string) =>
    listProducts(db, { q: term, page: 1, pageSize: 8, sort: "top" }, getImageResolver()).then((r) => r.items).catch(() => []);
  let items = q ? await search(q) : [];
  // A photo query often carries a model number we do not list: fall back to the item type.
  if (q && items.length === 0 && type && type !== q) items = await search(type);

  return (
    <main className="mx-auto max-w-[1180px] px-3 pb-10 pt-5 sm:px-4 md:px-6 md:pt-8 lg:px-8">
      <section className="rounded-lg bg-surface p-5 shadow-sm sm:p-7">
        <h1 className="text-[1.6rem] font-bold leading-tight text-text sm:text-[2rem]">{t("find.title")}</h1>
        <p className="mt-1.5 max-w-reading text-[0.95rem] text-text-muted">{t("find.sub")}</p>
        <form role="search" action="/find" className="mt-4 flex max-w-xl gap-2">
          <label htmlFor="find-q" className="sr-only">{t("shop.search.label")}</label>
          <input key={q} id="find-q" name="q" type="search" required maxLength={100} defaultValue={q} placeholder={t("find.placeholder")}
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-border bg-bg px-4 text-sm text-text outline-hidden placeholder:text-text-muted focus:ring-2 focus:ring-primary" />
          <button type="submit" aria-label={t("nav.search")} className="apx-btn apx-btn-pill inline-flex h-11 items-center gap-1.5 px-5 text-sm">
            <Search aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          </button>
        </form>
        <PhotoSearch labels={{ button: t("find.photo"), busy: t("find.photo.busy"), note: t("find.photo.note"), error: t("find.photo.error") }} />
        {one("photo") === "1" && <p className="mt-2 text-sm text-text-muted">{t("find.photo.check")}</p>}
      </section>

      {q && (
        <>
          <section aria-labelledby="find-ours" className="mt-8">
            <h2 id="find-ours" className="text-lg font-bold text-text">{t("find.ours")}</h2>
            {items.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">{t("find.ours.empty")}</p>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
                {items.map((p) => <li key={p.id}><ProductCard product={p} t={t} /></li>)}
              </ul>
            )}
          </section>

          <section aria-labelledby="find-stores" className="mt-8">
            <h2 id="find-stores" className="text-lg font-bold text-text">{t("find.results.title")}</h2>
            {/* Plain links, no prefetch: a store is only fetched (and paid for) when the visitor picks it. */}
            <nav aria-label={t("find.results.stores")} className="mt-3 flex gap-2">
              {(["amazon", "walmart"] as const).map((s) => (
                <a key={s} href={`/find?q=${encodeURIComponent(q)}${s === "walmart" ? "&store=walmart" : ""}`} rel="nofollow" aria-current={s === store ? "page" : undefined}
                  className={`${s === store ? "apx-btn apx-btn-pill" : "apx-btn-soft"} inline-flex min-h-10 items-center px-4 text-sm`}>
                  {s === "amazon" ? "Amazon" : "Walmart"}
                </a>
              ))}
            </nav>
            <Suspense key={`${store}:${q}`} fallback={<p role="status" className="mt-2 text-sm text-text-muted">{t("find.results.loading")}</p>}>
              <StoreResults q={q} store={store} sort={one("sort")} minStars={Number(one("stars")) || 0} maxPrice={Number(one("max")) || 0} />
            </Suspense>
          </section>
        </>
      )}
      <CompareBar labels={{ go: t("find.pick.go"), clear: t("find.pick.clear"), more: t("find.pick.more") }} />
    </main>
  );
}
