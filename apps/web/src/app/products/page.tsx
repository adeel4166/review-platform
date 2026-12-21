import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { listProducts, listSponsored } from "@/server/products";
import { listCategoryCounts } from "@/server/home-stats";
import { productListQuery } from "@/server/validation";
import { Pagination } from "@/components/Pagination";
import { ProductCard } from "@/components/ui/ProductCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { CompareToggle, CompareTray, SortSelect } from "@/components/products/StorefrontControls";
import { SORTS } from "@/components/products/sorts";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("products.title")} · ${t("app.name")}` };
}

type SP = Promise<Record<string, string | string[] | undefined>>;
const PAGE_SIZE = 16;

/** Storefront collection page (Shopify pattern): collection header, search + category chips + sort toolbar, 2/3/4-up product grid, floating compare tray. */
export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT();
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const parsed = productListQuery.safeParse({ ...raw, pageSize: PAGE_SIZE });
  const q = parsed.success ? parsed.data : productListQuery.parse({ pageSize: PAGE_SIZE });
  const [listRes, cats, sponsored] = await Promise.all([
    listProducts(db, q, getImageResolver()).catch(() => ({ items: [], total: 0, page: 1, pageSize: PAGE_SIZE })),
    listCategoryCounts(db, 12),
    q.page === 1 && !q.q ? listSponsored(db, q.category, getImageResolver()).catch(() => []) : Promise.resolve([]),
  ]);
  const { items, total, page, pageSize } = listRes;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const sort = q.sort ?? "new";
  const qsFor = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: q.q, category: q.category, sort: q.sort, verified: q.verified ? "1" : undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "sort" && v === "new")) p.set(k, v);
    const s = p.toString();
    return `/products${s ? `?${s}` : ""}`;
  };
  const href = (p: number) => qsFor({ page: p > 1 ? String(p) : undefined });
  // QA: a page past the end ("?page=99") sends the visitor to the last real page instead of "2 products" + "No products found".
  if (items.length === 0 && total > 0 && q.page > pages) redirect(href(pages));
  const activeCat = cats.find((c) => c.slug === q.category);
  const heading = activeCat?.name ?? (q.q ? `“${q.q}”` : q.verified ? t("products.verifiedOnly") : t("pages.products.shopAll"));
  const sortHrefs = Object.fromEntries(SORTS.map((s) => [s.value, qsFor({ sort: s.value })]));

  return (
    <main className="mx-auto max-w-[1180px] px-3 pb-10 pt-5 sm:px-4 md:px-6 md:pt-8 lg:px-8">
      {/* Collection header */}
      <header className="flex flex-col gap-1">
        {(q.q || activeCat) && <p className="text-xs font-bold uppercase tracking-[0.12em] text-link">{q.q ? t("nav.search") : t("products.category.label")}</p>}
        <h1 className="text-[1.75rem] font-bold leading-tight text-text md:text-[2.4rem]">{heading}</h1>
        <p className="text-sm text-text-muted" role="status">{t("products.count", { total })} · {t("pages.products.honest")}</p>
      </header>

      {/* Toolbar: search, categories, sort */}
      <div className="sticky top-14 z-20 -mx-3 mt-5 bg-bg/90 px-3 py-3 backdrop-blur-md sm:-mx-4 sm:px-4 md:top-[70px] md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form role="search" action="/products" className="relative w-full lg:max-w-sm">
            {q.category && <input type="hidden" name="category" value={q.category} />}
            {q.sort && <input type="hidden" name="sort" value={q.sort} />}
            {q.verified && <input type="hidden" name="verified" value="1" />}
            <label htmlFor="q" className="sr-only">{t("products.search.label")}</label>
            <Search aria-hidden="true" className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-text-muted" strokeWidth={1.8} />
            <input id="q" name="q" type="search" defaultValue={q.q ?? ""} maxLength={100} placeholder={t("products.search.label")}
              className="h-11 w-full rounded-full border-0 bg-surface pe-24 ps-11 text-sm text-text shadow-xs outline-hidden placeholder:text-text-muted focus:ring-2 focus:ring-primary" />
            <button type="submit" className="absolute end-1 top-1/2 inline-flex h-9 -translate-y-1/2 items-center rounded-full bg-primary px-4 text-sm font-bold text-on-primary transition-colors hover:bg-primary-hover">{t("products.search.submit")}</button>
          </form>

          <div className="flex min-w-0 items-center gap-2 lg:flex-1">
            {cats.length > 0 && (
              <nav aria-label={t("products.filters")} className="min-w-0 flex-1">
                <h2 className="sr-only">{t("products.category.label")}</h2>
                <ul className="apx-strip apx-fade-end flex gap-2 overflow-x-auto pe-6">
                  <li className="shrink-0">
                    <Link href={qsFor({ verified: q.verified ? "" : "1", page: undefined })} aria-current={q.verified ? "true" : undefined} title={t("products.verifiedHint")}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[0.85rem] font-semibold transition-colors ${q.verified ? "bg-primary text-on-primary" : "bg-surface text-text-muted shadow-xs hover:text-text"}`}>
                      <ShieldCheck aria-hidden="true" className="h-4 w-4" strokeWidth={2} />{t("feed.verified")}
                    </Link>
                  </li>
                  {[{ slug: "", name: t("products.category.all") }, ...cats].map((c) => {
                    const on = (q.category ?? "") === c.slug;
                    return (
                      <li key={c.slug || "all"} className="shrink-0">
                        <Link href={qsFor({ category: c.slug || undefined, page: undefined })} aria-current={on ? "true" : undefined}
                          className={`inline-flex h-10 items-center rounded-full px-4 text-[0.85rem] font-semibold transition-colors ${on ? "bg-text text-bg" : "bg-surface text-text-muted shadow-xs hover:text-text"}`}>
                          {c.name}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}
            <SortSelect value={sort} hrefFor={sortHrefs} />
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={t("products.empty")} description={t("products.emptyHint")}
            action={(q.q || q.category || q.verified) ? <Link href="/products" className="apx-btn apx-btn-pill">{t("products.filter.clear")}</Link> : undefined} />
        </div>
      ) : (
        <form action="/compare" method="get" className="mt-4">
          {sponsored.length > 0 && (
            <section aria-labelledby="sponsored-h" className="mb-8 rounded-lg bg-bg-subtle p-4">
              <h2 id="sponsored-h" className="text-xs font-bold uppercase tracking-[0.12em] text-text-muted">
                {t("pages.products.sponsored")} <span className="font-medium normal-case tracking-normal">· {t("pages.products.sponsoredNote")}</span>
              </h2>
              <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
                {sponsored.map((p) => <li key={`sp-${p.id}`} className="relative"><ProductCard product={p} t={t} /></li>)}
              </ul>
            </section>
          )}
          <h2 className="sr-only">{t("products.results")}</h2>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
            {items.map((p, i) => (
              <li key={p.id}>
                <ProductCard product={p} priority={i < 4} t={t} extra={<CompareToggle id={p.id} name={p.name} />} />
              </li>
            ))}
          </ul>
          <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-text-muted">
            <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.8} />
            {t("pages.products.tap.pre")} <span className="font-bold text-text">+</span> {t("pages.products.tap.post")}
          </p>
          <noscript>
            <div className="mt-4 flex justify-center"><button type="submit" className="apx-btn">{t("compare.go")}</button></div>
          </noscript>
          <CompareTray />
        </form>
      )}
      <Pagination page={page} pages={pages} href={href} />
    </main>
  );
}
