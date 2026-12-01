import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  BadgeCheck,
  BarChart3,
  ExternalLink,
  MessageSquare,
  MousePointerClick,
  Package,
  ShieldCheck,
  Star,
  Store,
  Users,
} from "lucide-react";
import { productImageUrl } from "@rp/core";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { getSellerDashboard } from "@/server/seller-views";
import { getImportSettings } from "@/server/product-import/settings";
import { SellerVerifiedBadge } from "@/components/seller/SellerVerifiedBadge";
import { SellerProductsPanel, type SellerProductItem } from "@/components/seller/SellerProductsPanel";
import { OwnershipPanel } from "@/components/seller/OwnershipPanel";
import { TeamPanel } from "@/components/seller/TeamPanel";
import { Badge } from "@/components/ui/Badge";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.sellerHub.metaTitle")} · ${t("app.name")}` };
}

type HubView = "overview" | "products" | "reviews" | "team";

/**
 * Dedicated Professional Seller Business Portal (Shopify Admin / G2 Vendor Hub architecture):
 * Completely separate from the consumer social feed — features a left Business Sidebar,
 * Outbound Store Click Analytics, Rating Breakdown, Full Product & Buy-Link CRUD, Customer Reviews Inbox, Team & Verification.
 */
export default async function SellerDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}`)}`);
  const d = await getSellerDashboard(db, { id: s.user.id, role: s.user.role }, id);
  if (!d) notFound();

  const view: HubView =
    sp.view === "products" || sp.view === "reviews" || sp.view === "team" ? sp.view : "overview";

  const { seller } = d;
  const openClaim = d.claims.some((c) => c.status === "PENDING" || c.status === "CONTESTED");
  const verified = seller.status === "VERIFIED" && !!seller.verifiedDomain;
  const resolver = getImageResolver();

  const [products, brandReviews, importSettings] = await Promise.all([
    db.product.findMany({
      where: { sellerId: seller.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        status: true,
        ratingAverage: true,
        reviewCount: true,
        purchaseUrl: true,
        storePlatform: true,
        priceLabel: true,
        outboundClicks: true,
        createdAt: true,
        category: { select: { name: true } },
        images: { where: { publishedAt: { not: null } }, orderBy: [{ isPrimary: "desc" }, { position: "asc" }], take: 1, select: { publicId: true, format: true } },
      },
    }),
    db.review.findMany({
      where: { product: { sellerId: seller.id }, status: "PUBLISHED" },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: 30,
      select: {
        id: true,
        rating: true,
        title: true,
        body: true,
        publishedAt: true,
        verifiedPurchaseAt: true,
        author: { select: { handle: true, displayName: true } },
        product: { select: { slug: true, name: true } },
      },
    }),
    // Not yet migrated / DB hiccup: hide the import box instead of failing the whole dashboard.
    getImportSettings(db).catch(() => null),
  ]);

  const totalClicks = products.reduce((sum, p) => sum + p.outboundClicks, 0);
  const totalReviews = products.reduce((sum, p) => sum + p.reviewCount, 0);
  const avgRating =
    totalReviews > 0
      ? products.reduce((sum, p) => sum + Number(p.ratingAverage) * p.reviewCount, 0) / totalReviews
      : 0;

  const starCounts = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: brandReviews.filter((r) => r.rating === star).length,
  }));

  const mappedProducts: SellerProductItem[] = products.map((p) => {
    const img = p.images[0];
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      categoryName: p.category.name,
      status: p.status,
      ratingAverage: Number(p.ratingAverage ?? 0),
      reviewCount: p.reviewCount,
      purchaseUrl: p.purchaseUrl,
      storePlatform: p.storePlatform,
      priceLabel: p.priceLabel,
      outboundClicks: p.outboundClicks,
      thumbUrl: img?.publicId ? productImageUrl(img.publicId, img.format, resolver) : null,
      createdAt: p.createdAt.toISOString(),
    };
  });

  const navItem = (active: boolean) =>
    `flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
      active
        ? "bg-primary-subtle font-semibold text-link"
        : "text-text-muted hover:bg-bg-subtle hover:text-text"
    }`;

  return (
    <main className="mx-auto max-w-[1220px] px-4 py-6 md:px-6 md:py-8">
      <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
        {/* Dedicated Business Portal Left Sidebar */}
        <aside aria-label={t("pages.sellerNav.label")} className="space-y-4 lg:sticky lg:top-20">
          <div className="rounded-lg bg-surface p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-link">
                <Store aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-text">{seller.name}</h1>
                <div className="mt-0.5">
                  {verified ? (
                    <SellerVerifiedBadge domain={seller.verifiedDomain!} />
                  ) : (
                    <Badge variant="neutral">{openClaim ? t("pages.sellerHub.pending") : t("pages.sellerHub.unverified")}</Badge>
                  )}
                </div>
              </div>
            </div>
            <Link
              href={`/sellers/${seller.slug}`}
              className="mt-3.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-bg-subtle text-xs font-semibold text-text transition-colors hover:bg-surface"
            >
              <span>{t("pages.sellerHub.storefront")}</span>
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>

          <nav className="space-y-1 rounded-lg bg-surface p-2 shadow-sm">
            <Link href={`/seller/${seller.id}`} className={navItem(view === "overview")}>
              <span className="flex items-center gap-2.5"><BarChart3 className="h-4 w-4" />{t("seller.dash.overview")}</span>
            </Link>
            <Link href={`/seller/${seller.id}?view=products`} className={navItem(view === "products")}>
              <span className="flex items-center gap-2.5"><Package className="h-4 w-4" />{t("pages.sellerNav.products")}</span>
              <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-bold tabular-nums text-text-muted">{products.length}</span>
            </Link>
            <Link href={`/seller/${seller.id}?view=reviews`} className={navItem(view === "reviews")}>
              <span className="flex items-center gap-2.5"><MessageSquare className="h-4 w-4" />{t("pages.sellerNav.reviews")}</span>
              <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-bold tabular-nums text-text-muted">{brandReviews.length}</span>
            </Link>
            <Link href={`/seller/${seller.id}?view=team`} className={navItem(view === "team")}>
              <span className="flex items-center gap-2.5"><Users className="h-4 w-4" />{t("pages.sellerNav.team")}</span>
            </Link>
            <Link href={`/seller/${seller.id}/analytics`} className={navItem(false)}>
              <span className="flex items-center gap-2.5"><BarChart3 className="h-4 w-4" />{t("pages.analytics.h1")}</span>
            </Link>
            {d.canManage && (
              <Link href={`/seller/${seller.id}/verification`} className={navItem(false)}>
                <span className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4" />{t("pages.sellerNav.verification")}</span>
              </Link>
            )}
          </nav>
        </aside>

        {/* Main Business Workspace */}
        <div className="min-w-0 space-y-6">
          {view === "overview" && (
            <>
              {/* 4 Business KPI Cards */}
              <section aria-label={t("pages.sellerHub.metrics")} className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <Package aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                    {t("pages.sellerHub.listed")}
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-text">{products.length}</p>
                </div>
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <MousePointerClick aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                    {t("pages.sellerHub.clicks")}
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-text">{totalClicks}</p>
                </div>
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <Star aria-hidden="true" className="h-3.5 w-3.5 text-star" />
                    {t("pages.analytics.avgRating")}
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-text">{avgRating > 0 ? avgRating.toFixed(1) : "—"}</p>
                </div>
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5 text-success" />
                    {t("pages.sellerHub.totalReviews")}
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-text">{totalReviews}</p>
                </div>
              </section>

              {/* Rating Breakdown & Quick Actions */}
              <div className="grid gap-6 md:grid-cols-12">
                <section className="rounded-lg bg-surface p-5 shadow-sm md:col-span-7">
                  <h2 className="text-sm font-bold text-text">{t("pages.sellerHub.distribution")}</h2>
                  <p className="mt-0.5 text-xs text-text-muted">{t("pages.sellerHub.distribution.body")}</p>
                  <ul className="mt-4 space-y-2.5">
                    {starCounts.map(({ star, count }) => {
                      const pct = brandReviews.length > 0 ? Math.round((count / brandReviews.length) * 100) : 0;
                      return (
                        <li key={star} className="flex items-center gap-3 text-xs">
                          <span className="w-8 font-semibold tabular-nums text-text">{star} ★</span>
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-bg-subtle">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="w-10 text-right tabular-nums text-text-muted">{count}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section className="flex flex-col justify-between rounded-lg bg-surface p-5 shadow-sm md:col-span-5">
                  <div>
                    <h2 className="text-sm font-bold text-text">{t("pages.sellerHub.quick")}</h2>
                    <p className="mt-0.5 text-xs text-text-muted">{t("pages.sellerHub.quick.body")}</p>
                  </div>
                  <div className="mt-4 space-y-2">
                    <Link href={`/seller/${seller.id}?view=products`} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary text-xs font-semibold text-on-primary hover:bg-primary-hover">
                      <Package className="h-4 w-4" />
                      {t("pages.sellerHub.manageProducts")}
                    </Link>
                    {!verified && d.canManage && (
                      <Link href={`/seller/${seller.id}/verification`} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-bg-subtle text-xs font-semibold text-text hover:bg-surface">
                        <ShieldCheck className="h-4 w-4 text-link" />
                        {t("pages.sellerHub.verifyDomain")}
                      </Link>
                    )}
                    <Link href={`/seller/${seller.id}?view=reviews`} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-surface text-xs font-semibold text-text hover:bg-bg-subtle">
                      <MessageSquare className="h-4 w-4" />
                      {t("pages.sellerHub.respond")}
                    </Link>
                  </div>
                </section>
              </div>

              {/* Products Quick Manager right on Overview too */}
              <SellerProductsPanel
                sellerId={seller.id}
                sellerName={seller.name}
                canManage={d.canManage}
                products={mappedProducts}
                amazonImport={importSettings?.enabled ?? false}
              />
            </>
          )}

          {view === "products" && (
            <SellerProductsPanel
              sellerId={seller.id}
              sellerName={seller.name}
              canManage={d.canManage}
              products={mappedProducts}
              amazonImport={importSettings?.enabled ?? false}
            />
          )}

          {view === "reviews" && (
            <section className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
              <h2 className="text-xl font-bold tracking-tight text-text">{t("pages.sellerNav.reviews")} ({brandReviews.length})</h2>
              <p className="mt-0.5 text-xs text-text-muted">{t("pages.sellerHub.reviews.body")}</p>
              {brandReviews.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-border bg-bg-subtle/40 px-6 py-10 text-center">
                  <MessageSquare aria-hidden="true" className="mx-auto h-8 w-8 text-text-muted" strokeWidth={1.5} />
                  <p className="mt-2 text-sm font-semibold text-text">{t("pages.sellerHub.reviews.empty")}</p>
                  <p className="mt-1 text-xs text-text-muted">{t("pages.sellerHub.reviews.emptyBody")}</p>
                </div>
              ) : (
                <ul className="mt-5 divide-y divide-border">
                  {brandReviews.map((r) => (
                    <li key={r.id} className="py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-bg-subtle px-2 py-0.5 font-bold tabular-nums text-text">
                            <Star aria-hidden="true" className="h-3 w-3 fill-current text-star" />
                            {r.rating}.0
                          </span>
                          <Link href={`/u/${r.author.handle}`} className="font-semibold text-text hover:underline">@{r.author.handle}</Link>
                          <span className="text-text-muted">{t("pages.sellerHub.on", { product: r.product.name })}</span>
                          {r.verifiedPurchaseAt && <Badge variant="verified">{t("pages.sellerHub.verified")}</Badge>}
                        </div>
                        <Link href={`/products/${r.product.slug}#rv-${r.id}`} className="text-xs font-semibold text-link hover:underline">
                          {t("pages.sellerHub.viewReply")}
                        </Link>
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-text">{r.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-text-muted">{r.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {view === "team" && (
            <div className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
              <TeamPanel
                sellerId={seller.id}
                selfId={d.selfId}
                canInvite={d.canManage}
                canRemove={d.canRemove}
                members={d.members}
                invitations={d.invitations.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt.toISOString() }))}
              />
              {d.canRemove && (
                <details className="mt-6 border-t border-border pt-4">
                  <summary className="cursor-pointer text-xs font-semibold text-text-muted hover:text-text">
                    {t("pages.sellerHub.advanced")}
                  </summary>
                  <div className="mt-3">
                    <OwnershipPanel sellerId={seller.id} selfId={d.selfId} members={d.members} />
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
