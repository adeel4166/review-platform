import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { paddleConfig } from "@/server/billing/paddle";
import { loadBillingStatus } from "@/server/billing/service";
import { CancelSubscriptionButton, PaddlePlanButtons } from "@/components/seller/PaddleBilling";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/en";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("billing.title")} · ${t("app.name")}` };
}

const card = "rounded-lg bg-surface p-5 shadow-sm";

/** Subscription page of a business: the Seller Hub opens only with an active subscription (Paddle, monthly or yearly). */
export default async function SellerBillingPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}/billing`)}`);
  const b = await loadBillingStatus(db, { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor }, id);
  if (!b) notFound();
  const sub = b.subscription;
  const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
  const live = sub && (sub.status === "ACTIVE" || sub.status === "TRIALING" || sub.status === "PAST_DUE");

  return (
    <main className="mx-auto max-w-[820px] space-y-6 px-4 py-6 md:px-6 md:py-8">
      <div>
        <Link href={`/seller/${id}`} className="text-sm font-semibold text-link hover:underline">← {b.seller.name}</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">{t("billing.title")}</h1>
        <p className="mt-1 max-w-reading text-sm text-text-muted">{t("billing.intro")}</p>
      </div>

      <section className={card} aria-live="polite">
        {b.active ? (
          <div className="space-y-1 text-sm">
            <p className="font-bold text-success">{t("billing.status.active")}{sub?.planType ? ` · ${t(`billing.plan.${sub.planType}` as MessageKey)}` : ""}</p>
            {sub?.cancelAt ? <p className="text-text-muted">{t("billing.status.cancelAt", { date: day(sub.cancelAt) })}</p>
              : sub?.currentPeriodEnd ? <p className="text-text-muted">{t("billing.status.renews", { date: day(sub.currentPeriodEnd) })}</p>
              : b.accessUntil ? <p className="text-text-muted">{t("billing.status.until", { date: day(b.accessUntil) })}</p> : null}
            {sub?.status === "PAST_DUE" && <p className="text-warning">{t("billing.status.pastDue")}</p>}
            <div className="flex flex-wrap gap-3 pt-3">
              <Link href={`/seller/${id}`} className="apx-btn apx-btn-pill min-h-10 px-5 text-sm">{t("billing.openHub")}</Link>
              {b.isOwner && live && !sub?.cancelAt && <CancelSubscriptionButton sellerId={id} />}
            </div>
          </div>
        ) : (
          <p className="text-sm text-text-muted">{t("billing.status.none")}</p>
        )}
      </section>

      {!b.active && (b.isOwner
        ? <PaddlePlanButtons sellerId={id} enabled={!!paddleConfig()} />
        : <p className="text-sm text-text-muted">{t("billing.askOwner")}</p>)}
    </main>
  );
}
