import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BarChart3, MessageSquare, Package, ShieldCheck, Store, Users } from "lucide-react";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getSellerDashboard } from "@/server/seller-views";
import { ClaimWizard } from "@/components/seller/ClaimWizard";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("seller.dash.verification")} · ${t("app.name")}` };

/** Redesigned Brand Verification Page inside the unified 2-column Seller Business Portal. */
export default async function SellerVerificationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}/verification`)}`);
  const d = await getSellerDashboard(db, { id: s.user.id, role: s.user.role }, id);
  if (!d || !d.canManage) notFound();

  const navItem = (active: boolean) =>
    `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
      active
        ? "bg-primary-subtle font-semibold text-primary"
        : "text-text-muted hover:bg-bg-subtle hover:text-text"
    }`;

  return (
    <main className="mx-auto max-w-[1220px] px-4 py-6 md:px-6 md:py-8">
      <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
        <aside aria-label="Seller Hub navigation" className="space-y-4 lg:sticky lg:top-20">
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary">
                <Store aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-text">{d.seller.name}</p>
                <p className="text-xs text-text-muted">Brand Verification</p>
              </div>
            </div>
          </div>

          <nav className="space-y-1 rounded-2xl border border-border bg-surface p-2 shadow-xs">
            <Link href={`/seller/${d.seller.id}`} className={navItem(false)}>
              <BarChart3 className="h-4 w-4" />Overview
            </Link>
            <Link href={`/seller/${d.seller.id}?view=products`} className={navItem(false)}>
              <Package className="h-4 w-4" />Products &amp; Links
            </Link>
            <Link href={`/seller/${d.seller.id}?view=reviews`} className={navItem(false)}>
              <MessageSquare className="h-4 w-4" />Customer Reviews
            </Link>
            <Link href={`/seller/${d.seller.id}?view=team`} className={navItem(false)}>
              <Users className="h-4 w-4" />Team &amp; Access
            </Link>
            <Link href={`/seller/${d.seller.id}/verification`} className={navItem(true)}>
              <ShieldCheck className="h-4 w-4" />Brand Verification
            </Link>
          </nav>
        </aside>

        <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
          <Link href={`/seller/${d.seller.id}`} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-text lg:hidden">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Seller Hub</span>
          </Link>
          <div className="mb-5 flex items-center gap-3 border-b border-border pb-4">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-text">Verify Brand Ownership</h1>
              <p className="text-xs text-text-muted">Earn a Verified Brand badge and unlock official replies to customer reviews.</p>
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
