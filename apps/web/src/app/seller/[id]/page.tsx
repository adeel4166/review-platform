import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sellerHasAccess } from "@/server/billing/service";
import { SellerInbox } from "@/components/seller/growth/SellerInbox";
import { BadgeCheck, Send, MessageSquare, MousePointerClick, Package, ShieldCheck, Star } from "lucide-react";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getImageResolver } from "@/server/storage";
import { getSellerDashboard } from "@/server/seller-views";
import { loadSellerHubData } from "@/server/seller-hub";
import { loadChecklistFacts } from "@/server/seller-checklist";
import { LatestReviews, NeedsAttention, SetupChecklist } from "@/components/seller/studio/OverviewCards";
import { SellerProductsPanel, type SellerProductItem } from "@/components/seller/SellerProductsPanel";
import { OwnershipPanel } from "@/components/seller/OwnershipPanel";
import { TeamPanel } from "@/components/seller/TeamPanel";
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
  searchParams: Promise<{ view?: string; filter?: string; page?: string; productId?: string }>;
}) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}`)}`);
  const d = await getSellerDashboard(db, { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor }, id);
  if (!d) notFound();
  // The Seller Hub is for paying businesses: no active subscription -> Billing.

  const view: HubView =
    sp.view === "products" || sp.view === "reviews" || sp.view === "team" ? sp.view : "overview";

  const { seller } = d;
  const verified = seller.status === "VERIFIED" && !!seller.verifiedDomain;
  const resolver = getImageResolver();

  const hub = await loadSellerHubData(db, seller.id, resolver);
  const actor = { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor };
  const isPro = await sellerHasAccess(db, actor, seller.id);
  const { reviews: brandReviews, starCounts, amazonImport } = hub;
  const totalClicks = hub.kpis.clicks;
  const totalReviews = hub.kpis.reviews;
  const avgRating = hub.kpis.averageRating ?? 0;
  const mappedProducts: SellerProductItem[] = hub.products;
  const products = mappedProducts;

  const facts = view === "overview" ? await loadChecklistFacts(db, seller.id, hub.products, verified) : null;

  const heading = { overview: t("seller.dash.overview"), products: t("pages.sellerNav.products"), reviews: t("pages.sellerNav.reviews"), team: t("pages.sellerNav.team") }[view];

  // The business rail and top bar come from `seller/[id]/layout.tsx` (Seller Studio); this page is just the workspace.
  return (
    <main className="mx-auto max-w-[1220px] px-4 py-6 md:px-6 md:py-8">
      <div className="min-w-0 space-y-6">
          <h1 className="text-[1.75rem] font-bold tracking-tight text-text">{heading}</h1>
          {view === "overview" && (
            <>
              {facts && <SetupChecklist sellerId={seller.id} facts={facts} canManage={d.canManage} />}

              {/* 4 Business KPI Cards */}
              <section aria-label={t("pages.sellerHub.metrics")} className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <Package aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                    {t("pages.sellerHub.listed")}
                  </p>
                  <p className="mt-2 text-[2rem] font-bold leading-tight tabular-nums text-text">{products.length}</p>
                </div>
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <MousePointerClick aria-hidden="true" className="h-3.5 w-3.5 text-link" />
                    {t("pages.sellerHub.clicks")}
                  </p>
                  <p className="mt-2 text-[2rem] font-bold leading-tight tabular-nums text-text">{totalClicks}</p>
                </div>
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <Star aria-hidden="true" className="h-3.5 w-3.5 text-star" />
                    {t("pages.analytics.avgRating")}
                  </p>
                  <p className="mt-2 text-[2rem] font-bold leading-tight tabular-nums text-text">{avgRating > 0 ? avgRating.toFixed(1) : "—"}</p>
                </div>
                <div className="rounded-lg bg-surface p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
                    <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5 text-success" />
                    {t("pages.sellerHub.totalReviews")}
                  </p>
                  <p className="mt-2 text-[2rem] font-bold leading-tight tabular-nums text-text">{totalReviews}</p>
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
                    <Link href={`/seller/${seller.id}/requests`} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-surface text-xs font-semibold text-text hover:bg-bg-subtle">
                      <Send className="h-4 w-4" />
                      {t("sg.nav.requests")}
                    </Link>
                    <Link href={`/seller/${seller.id}?view=reviews`} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-surface text-xs font-semibold text-text hover:bg-bg-subtle">
                      <MessageSquare className="h-4 w-4" />
                      {t("pages.sellerHub.respond")}
                    </Link>
                  </div>
                </section>
              </div>

              {/* What is waiting, and the newest reviews. Products are managed in the Products view (one place for each job). */}
              {facts && (
                <div className="grid gap-6 md:grid-cols-12">
                  <div className="md:col-span-5"><NeedsAttention sellerId={seller.id} facts={facts} /></div>
                  <div className="md:col-span-7"><LatestReviews sellerId={seller.id} reviews={brandReviews} /></div>
                </div>
              )}
            </>
          )}

          {view === "products" && (
            <SellerProductsPanel
              sellerId={seller.id}
              sellerName={seller.name}
              canManage={d.canManage}
              products={mappedProducts}
              amazonImport={amazonImport}
            />
          )}

          {view === "reviews" && (
            <SellerInbox actor={actor} sellerId={seller.id} sellerName={seller.name} canManage={d.canManage} isPro={isPro} sp={sp} />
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
    </main>
  );
}
