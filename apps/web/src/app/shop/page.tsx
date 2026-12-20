import Link from "next/link";
import { Camera, Scale, Search, ShieldCheck } from "lucide-react";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { listProducts } from "@/server/products";
import { listCategoryCounts } from "@/server/home-stats";
import { cached } from "@/server/ttl-cache";
import { ProductCard } from "@/components/ui/ProductCard";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("shell.nav.shopHome")} · ${t("app.name")}` };
}

const NONE = { items: [] as Awaited<ReturnType<typeof listProducts>>["items"] };

/** Shop home (public): search, categories and product rows. Social lives at `/`; this is the Shop side of the switch. */
export default async function ShopHome() {
  const t = await getT();
  const resolver = getImageResolver();
  const [cats, top, fresh, verified] = await Promise.all([
    cached("shop:categories", 60_000, () => listCategoryCounts(db, 12)).catch(() => []),
    cached("shop:top", 60_000, () => listProducts(db, { page: 1, pageSize: 8, sort: "top" }, resolver)).catch(() => NONE),
    cached("shop:new", 60_000, () => listProducts(db, { page: 1, pageSize: 8, sort: "new" }, resolver)).catch(() => NONE),
    cached("shop:verified", 60_000, () => listProducts(db, { page: 1, pageSize: 4, sort: "top", verified: "1" }, resolver)).catch(() => NONE),
  ]);

  const row = (id: string, title: string, href: string, items: typeof top.items) =>
    items.length === 0 ? null : (
      <section aria-labelledby={id} className="mt-8">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={id} className="text-lg font-bold text-text">{title}</h2>
          <Link href={href} className="text-sm font-semibold text-link hover:underline">{t("shop.seeAll")}</Link>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
          {items.map((p) => <li key={p.id}><ProductCard product={p} t={t} /></li>)}
        </ul>
      </section>
    );

  const empty = top.items.length === 0 && fresh.items.length === 0;

  return (
    <main className="mx-auto max-w-[1180px] px-3 pb-10 pt-5 sm:px-4 md:px-6 md:pt-8 lg:px-8">
      <section className="rounded-lg bg-surface p-5 shadow-sm sm:p-7">
        <h1 className="text-[1.6rem] font-bold leading-tight text-text sm:text-[2rem]">{t("shop.hero.title")}</h1>
        <p className="mt-1.5 max-w-reading text-[0.95rem] text-text-muted">{t("shop.hero.sub")}</p>
        <form role="search" action="/products" className="mt-4 flex max-w-xl gap-2">
          <label htmlFor="shop-q" className="sr-only">{t("shop.search.label")}</label>
          <input id="shop-q" name="q" type="search" maxLength={100} placeholder={t("shell.search.placeholder")}
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-border bg-bg px-4 text-sm text-text outline-hidden placeholder:text-text-muted focus:ring-2 focus:ring-primary" />
          <button type="submit" aria-label={t("nav.search")} className="apx-btn apx-btn-pill inline-flex h-11 items-center gap-1.5 px-5 text-sm">
            <Search aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          </button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Link href="/find" className="apx-btn-soft inline-flex min-h-10 items-center gap-1.5 px-4 text-sm"><Camera aria-hidden="true" className="h-4 w-4" />{t("shop.find")}</Link>
          <Link href="/products?verified=1" className="apx-btn-soft inline-flex min-h-10 items-center gap-1.5 px-4 text-sm"><ShieldCheck aria-hidden="true" className="h-4 w-4" />{t("feed.verified")}</Link>
          <Link href="/compare" className="apx-btn-soft inline-flex min-h-10 items-center gap-1.5 px-4 text-sm"><Scale aria-hidden="true" className="h-4 w-4" />{t("shop.compare")}</Link>
        </div>
      </section>

      {cats.length > 0 && (
        <section aria-labelledby="shop-cats" className="mt-8">
          <h2 id="shop-cats" className="text-lg font-bold text-text">{t("shop.categories")}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {cats.map((c) => (
              <li key={c.slug}>
                <Link href={`/products?category=${encodeURIComponent(c.slug)}`} className="inline-block rounded-full bg-surface px-3.5 py-1.5 text-[0.85rem] font-semibold text-text-muted shadow-xs transition-colors hover:bg-primary hover:text-on-primary">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {row("shop-top", t("shop.top"), "/products?sort=top", top.items)}
      {row("shop-verified", t("shop.verified"), "/products?verified=1", verified.items)}
      {row("shop-new", t("shop.new"), "/products", fresh.items)}
      {empty && <p className="mt-8 text-sm text-text-muted">{t("shop.empty")}</p>}
    </main>
  );
}
