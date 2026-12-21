import type { ReactNode } from "react";
import { Suspense } from "react";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { sellerHasAccess } from "@/server/billing/service";
import { getSellerDashboard } from "@/server/seller-views";
import { getT } from "@/i18n/server";
import { SellerSidebar } from "@/components/seller/studio/SellerSidebar";

/**
 * Seller Studio workspace: the business rail on the left of every /seller/[id] page. Each page still checks access itself
 * (sign-in redirect, 404), so when the viewer has no access this just renders the page and lets it respond.
 */
export default async function SellerWorkspaceLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await auth();
  if (!s?.user?.id) return <>{children}</>;
  const actor = { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor };
  const d = await getSellerDashboard(db, actor, id).catch(() => null);
  if (!d) return <>{children}</>;
  const [t, isPro] = await Promise.all([getT(), sellerHasAccess(db, actor, id).catch(() => false)]);
  const verified = d.seller.status === "VERIFIED" && !!d.seller.verifiedDomain;
  return (
    <div className="mx-auto flex max-w-[90rem] flex-col lg:flex-row">
      <Suspense fallback={null}>
        <SellerSidebar
          sellerId={d.seller.id} name={d.seller.name} slug={d.seller.slug} verified={verified} isPro={isPro} canManage={d.canManage}
          labels={{
            nav: t("pages.sellerNav.label"), overview: t("seller.dash.overview"), products: t("pages.sellerNav.products"), reviews: t("pages.sellerNav.reviews"),
            team: t("pages.sellerNav.team"), requests: t("sg.nav.requests"), analytics: t("pages.analytics.h1"), widgets: t("sg.nav.widgets"),
            profile: t("sg.nav.profile"), billing: t("sg.nav.billing"), verification: t("pages.sellerNav.verification"), storefront: t("pages.sellerHub.storefront"),
            free: t("sg.nav.free"), verified: t("studio.verified"), unverified: t("pages.sellerHub.unverified"),
          }}
        />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
