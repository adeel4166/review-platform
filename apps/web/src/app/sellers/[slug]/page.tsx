import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Globe, Package, Store } from "lucide-react";
import { ProductThumb } from "@/components/ui/ProductCard";
import { SellerVerifiedBadge } from "@/components/seller/SellerVerifiedBadge";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { db } from "@/server/db";
import { getPublicSeller } from "@/server/seller-views";
import { excerpt } from "@/server/seo";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic"; // verification state must never be served from a stale cache

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const s = await getPublicSeller(db, (await params).slug);
  if (!s) return { title: `${t("pages.sellerPublic.notFound")} · ${t("app.name")}` };
  return { title: `${t("pages.sellerPublic.metaTitle", { name: s.name })} · ${t("app.name")}`, description: excerpt(s.description) ?? t("pages.sellerPublic.metaDescription", { name: s.name, app: t("app.name") }), alternates: { canonical: `/sellers/${s.slug}` } };
}

/** Redesigned ApexFans-style Public Brand Storefront Page. */
export default async function PublicSellerPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const seller = await getPublicSeller(db, (await params).slug);
  if (!seller) notFound();

  return (
    <main className="mx-auto max-w-[980px] space-y-6 px-4 py-6 md:px-6 md:py-10">
      {/* Brand Storefront Header Card */}
      <header className="overflow-hidden rounded-lg bg-surface shadow-sm">
        <div aria-hidden="true" className="h-28 w-full bg-gradient-brand opacity-90 sm:h-36" />
        <div className="px-5 pb-6 sm:px-7">
          <div className="relative z-10 -mt-9 flex flex-wrap items-end justify-between gap-4">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-surface bg-primary-subtle text-link shadow-md">
              <Store aria-hidden="true" className="h-7 w-7" strokeWidth={1.8} />
            </span>

            {seller.websiteUrl && /^https?:\/\//i.test(seller.websiteUrl) && (
              <a
                href={seller.websiteUrl}
                rel="nofollow noopener noreferrer ugc"
                target="_blank"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-bg-subtle px-4 text-xs font-semibold text-text transition-colors hover:bg-surface"
              >
                <Globe aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                <span>{t("pages.sellerPublic.visitWebsite")}</span>
                <ExternalLink aria-hidden="true" className="h-3 w-3 text-text-muted" />
              </a>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-text">{seller.name}</h1>
              {seller.verifiedDomain ? (
                <SellerVerifiedBadge domain={seller.verifiedDomain} />
              ) : (
                <span data-testid="seller-unverified">
                  <Badge variant="neutral">
                    {seller.status === "SUSPENDED"
                      ? t("seller.public.suspended")
                      : seller.status === "PENDING_VERIFICATION"
                        ? t("seller.public.pending")
                        : t("seller.public.unverified")}
                  </Badge>
                </span>
              )}
            </div>

            {seller.verifiedDomain && (
              <p className="text-xs text-text-muted">{t("seller.public.verifiedNote")}</p>
            )}

            {seller.description && (
              <p className="max-w-reading whitespace-pre-line text-sm leading-relaxed text-text-muted">
                {seller.description}
              </p>
            )}
          </div>
        </div>
      </header>

      {/* Listed Products Grid */}
      <section aria-labelledby="sp-h">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="sp-h" className="flex items-center gap-2 text-lg font-bold tracking-tight text-text">
            <Package aria-hidden="true" className="h-5 w-5 text-link" />
            <span>{t("seller.public.products")} ({seller.products.length})</span>
          </h2>
        </div>

        {seller.products.length === 0 ? (
          <EmptyState
            level={3}
            title={t("seller.public.noProducts")}
            description={t("pages.sellerPublic.noProductsBody")}
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {seller.products.map((p) => (
              <li key={p.id} className="group relative overflow-hidden rounded-lg bg-surface p-4 shadow-sm transition-all hover:border-primary hover:shadow-md">
                <ProductThumb name={p.name} />
                <h3 className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-text group-hover:text-link">
                  <Link className="after:absolute after:inset-0 after:content-['']" href={`/products/${p.slug}`}>
                    {p.name}
                  </Link>
                </h3>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
