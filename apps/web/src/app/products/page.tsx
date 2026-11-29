import Link from "next/link";
import { Search } from "lucide-react";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { listProducts } from "@/server/products";
import { listCategoryCounts } from "@/server/home-stats";
import { productListQuery } from "@/server/validation";
import { Pagination } from "@/components/Pagination";
import { ProductCard } from "@/components/ui/ProductCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("products.title")} · ${t("app.name")}` };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const parsed = productListQuery.safeParse({ ...raw, pageSize: 12 });
  const q = parsed.success ? parsed.data : productListQuery.parse({ pageSize: 12 });
  const [listRes, cats] = await Promise.all([
    listProducts(db, q, getImageResolver()).catch(() => ({ items: [], total: 0, page: 1, pageSize: 12 })),
    listCategoryCounts(db, 12),
  ]);
  const { items, total, page, pageSize } = listRes;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => `/products?${new URLSearchParams({ ...(q.q ? { q: q.q } : {}), ...(q.category ? { category: q.category } : {}), page: String(p) })}`;
  return (
    <main className="mx-auto max-w-content px-4 py-8 md:px-6 lg:px-8">
      <div className="rounded-3xl border border-border bg-surface p-6 shadow-xs md:p-8">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{t("products.title")}</h1>
        <form role="search" action="/products" className="mt-5 flex max-w-2xl flex-col gap-2 sm:flex-row">
          {q.category && <input type="hidden" name="category" value={q.category} />}
          <label htmlFor="q" className="sr-only">{t("products.search.label")}</label>
          <div className="relative flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input id="q" name="q" type="search" defaultValue={q.q ?? ""} maxLength={100} placeholder={t("products.search.label")}
              className="min-h-target w-full min-w-0 rounded-xl border border-border-strong bg-bg-subtle pe-4 ps-10 transition-colors focus:border-primary focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus" />
          </div>
          <button type="submit" className="min-h-target rounded-xl bg-primary px-6 font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-hover">{t("products.search.submit")}</button>
        </form>
        {cats.length > 0 && (
          <nav aria-label={t("products.filters")} className="mt-5">
            <h2 className="sr-only">{t("products.category.label")}</h2>
            <ul className="flex flex-wrap gap-2">
              {[{ slug: "", name: t("products.category.all") }, ...cats].map((c) => {
                const on = (q.category ?? "") === c.slug;
                const qs = new URLSearchParams({ ...(q.q ? { q: q.q } : {}), ...(c.slug ? { category: c.slug } : {}) }).toString();
                return (
                  <li key={c.slug || "all"}>
                    <Link href={`/products${qs ? `?${qs}` : ""}`} aria-current={on ? "true" : undefined}
                      className={`inline-flex min-h-target items-center rounded-full border px-4 text-sm font-medium transition-colors ${on ? "border-primary bg-primary-subtle text-on-primary-subtle shadow-xs" : "border-border bg-surface hover:border-border-strong hover:bg-bg-subtle"}`}>
                      {c.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>

      <p className="mt-5 text-sm font-medium text-text-muted" role="status">{t("products.count", { total })}</p>
      {items.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={t("products.empty")} description={t("products.emptyHint")}
            action={q.q ? <Link href="/products" className="inline-flex min-h-target items-center rounded-xl bg-primary px-5 font-semibold text-on-primary">{t("products.filter.clear")}</Link> : undefined} />
        </div>
      ) : (
        <form action="/compare" method="get" className="mt-4">
          <h2 className="sr-only">{t("products.results")}</h2>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p, i) => (
              <li key={p.id}>
                <ProductCard product={p} priority={i < 3} extra={<label className="inline-flex min-h-target cursor-pointer items-center gap-2 text-sm text-text-muted hover:text-text"><input type="checkbox" name="ids" value={p.id} className="h-4.5 w-4.5 rounded-sm accent-primary" />{t("compare.add")}<span className="sr-only">: {p.name}</span></label>} />
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <button type="submit" className="min-h-target rounded-xl border border-border-strong bg-bg-subtle px-5 font-semibold text-text transition-colors hover:bg-surface">{t("compare.go")}</button>
            <p className="text-sm text-text-muted">{t("compare.hint")}</p>
          </div>
        </form>
      )}
      <Pagination page={page} pages={pages} href={href} />
    </main>
  );
}
