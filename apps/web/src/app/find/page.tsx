import Link from "next/link";
import { ExternalLink, Search } from "lucide-react";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { listProducts } from "@/server/products";
import { effectiveAffiliateTags } from "@/server/admin/affiliate";
import { isStoreId, STORES, storeSearchLinks } from "@/server/store-links";
import { ProductCard } from "@/components/ui/ProductCard";
import { PhotoSearch } from "@/components/find/PhotoSearch";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("find.title")} · ${t("app.name")}`, robots: { index: false } };
}

type Params = Promise<Record<string, string | string[] | undefined>>;

/** Price Finder (public): our own matching products, then each store's search page. No store data is shown here. */
export default async function FindPage({ searchParams }: { searchParams: Params }) {
  const raw = await searchParams;
  const one = (k: string) => String((Array.isArray(raw[k]) ? raw[k][0] : raw[k]) ?? "").trim().slice(0, 100);
  const q = one("q"), type = one("type"), store = isStoreId(raw.store) ? raw.store : undefined;
  const t = await getT();

  const search = (term: string) =>
    listProducts(db, { q: term, page: 1, pageSize: 8, sort: "top" }, getImageResolver()).then((r) => r.items).catch(() => []);
  let items = q ? await search(q) : [];
  // A photo query often carries a model number we do not list: fall back to the item type.
  if (q && items.length === 0 && type && type !== q) items = await search(type);
  const links = q ? storeSearchLinks(q, await effectiveAffiliateTags(db).catch(() => new Map<string, string>()), store) : [];

  const storeHref = (id?: string) => `/find?${new URLSearchParams({ q, ...(type ? { type } : {}), ...(id ? { store: id } : {}) })}`;
  const chip = (href: string, label: string, on: boolean) => (
    <li key={label}>
      <Link href={href} aria-current={on ? "true" : undefined} className={`inline-block rounded-full px-3.5 py-1.5 text-[0.85rem] font-semibold shadow-xs ${on ? "bg-primary text-on-primary" : "bg-surface text-text-muted"}`}>
        {label}
      </Link>
    </li>
  );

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
            <h2 id="find-stores" className="text-lg font-bold text-text">{t("find.stores")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {chip(storeHref(), t("find.stores.all"), !store)}
              {STORES.map((s) => chip(storeHref(s.id), s.name, store === s.id))}
            </ul>
            <ul className="mt-4 flex flex-wrap gap-3">
              {links.map((l) => (
                <li key={l.id}>
                  <a href={l.url} target="_blank" rel="sponsored nofollow noopener noreferrer" className="apx-btn apx-btn-pill inline-flex min-h-11 items-center gap-2 px-5 text-sm">
                    {t("find.stores.open", { store: l.name })}
                    <ExternalLink aria-hidden="true" className="h-4 w-4" />
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-text-muted">{t("find.stores.note")}{links.some((l) => l.affiliate) && ` ${t("find.stores.affiliate")}`}</p>
          </section>
        </>
      )}
    </main>
  );
}
