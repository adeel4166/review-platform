import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BarChart3, MessageSquare, Package, ShieldCheck, Store, Users } from "lucide-react";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getSellerDashboard } from "@/server/seller-views";
import { ClaimWizard } from "@/components/seller/ClaimWizard";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("seller.dash.verification")} · ${t("app.name")}` };
}

/** Redesigned Brand Verification Page inside the unified 2-column Seller Business Portal. */
export default async function SellerVerificationPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}/verification`)}`);
  const d = await getSellerDashboard(db, { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor }, id);
  if (!d || !d.canManage) notFound();

  const navItem = (active: boolean) =>
    `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
      active
        ? "bg-primary-subtle font-semibold text-link"
        : "text-text-muted hover:bg-bg-subtle hover:text-text"
    }`;

  return (
    <main className="mx-auto max-w-[1220px] px-4 py-6 md:px-6 md:py-8">
      <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
        <aside aria-label={t("pages.sellerNav.label")} className="space-y-4 lg:sticky lg:top-20">
          <div className="rounded-lg bg-surface p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-link">
                <Store aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-text">{d.seller.name}</p>
                <p className="text-xs text-text-muted">{t("pages.sellerNav.verification")}</p>
              </div>
            </div>
          </div>

          <nav className="space-y-1 rounded-lg bg-surface p-2 shadow-sm">
            <Link href={`/seller/${d.seller.id}`} className={navItem(false)}>
              <BarChart3 className="h-4 w-4" />{t("seller.dash.overview")}
            </Link>
            <Link href={`/seller/${d.seller.id}?view=products`} className={navItem(false)}>
              <Package className="h-4 w-4" />{t("pages.sellerNav.products")}
            </Link>
            <Link href={`/seller/${d.seller.id}?view=reviews`} className={navItem(false)}>
              <MessageSquare className="h-4 w-4" />{t("pages.sellerNav.reviews")}
            </Link>
            <Link href={`/seller/${d.seller.id}?view=team`} className={navItem(false)}>
              <Users className="h-4 w-4" />{t("pages.sellerNav.team")}
            </Link>
            <Link href={`/seller/${d.seller.id}/verification`} className={navItem(true)}>
              <ShieldCheck className="h-4 w-4" />{t("pages.sellerNav.verification")}
            </Link>
          </nav>
        </aside>

        <section className="rounded-lg bg-surface p-5 shadow-sm sm:p-7">
          <div className="mb-5 flex items-center gap-3 border-b border-border pb-4">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-link">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-text">{t("pages.verification.h1")}</h1>
              <p className="text-xs text-text-muted">{t("pages.verification.intro")}</p>
            </div>
          </div>

          <ClaimWizard
            sellerId={d.seller.id}
            initialClaims={d.claims.map((c) => ({
              id: c.id,
              method: c.method,
              status: c.status,
              domain: c.domain,
              lastCheckOutcome: c.lastCheckOutcome,
              challengeExpiresAt: c.challengeExpiresAt?.toISOString() ?? null,
              lastCheckAt: c.lastCheckAt?.toISOString() ?? null,
              verifiedUntil: c.verifiedUntil?.toISOString() ?? null,
            }))}
          />
        </section>
      </div>
    </main>
  );
}
