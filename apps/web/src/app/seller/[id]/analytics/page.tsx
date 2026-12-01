import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getSellerDashboard } from "@/server/seller-views";
import { effectivePlan, sellerAnalytics } from "@/server/business-plans";
import { PlanUpgradeButton } from "@/components/seller/PlanUpgradeButton";
import { safepayConfig } from "@/server/billing/safepay";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.analytics.metaTitle")} · ${t("app.name")}` };
}

const card = "rounded-lg bg-surface p-5 shadow-sm";

/** Business analytics: totals for every plan, 30-day trends and per-product numbers on Pro. Members of the business only. */
export default async function SellerAnalyticsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ billing?: string }> }) {
  const t = await getT();
  const { id } = await params;
  const billing = (await searchParams).billing;
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}/analytics`)}`);
  const d = await getSellerDashboard(db, { id: s.user.id, role: s.user.role }, id);
  if (!d) notFound();
  const row = await db.seller.findUnique({ where: { id }, select: { plan: true, planUntil: true, planRequestedAt: true } });
  const plan = row ? effectivePlan(row) : "FREE";
  const a = await sellerAnalytics(db, id, plan);
  const isOwner = d.members.some((m) => m.userId === s.user.id && m.role === "OWNER");
  const maxClicks = Math.max(1, ...(a.daily ?? []).map((x) => x.clicks));

  return (
    <main className="mx-auto max-w-[1100px] space-y-6 px-4 py-6 md:px-6 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/seller/${id}`} className="text-sm font-semibold text-link hover:underline">← {d.seller.name}</Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">{t("pages.analytics.h1")}</h1>
          <p className="mt-1 text-sm text-text-muted">{t("pages.analytics.intro")}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${plan === "PRO" ? "bg-primary text-on-primary" : "bg-bg-subtle text-text-muted"}`}>
          {plan === "PRO" ? `Pro${row?.planUntil ? ` · ${t("pages.analytics.until", { date: row.planUntil.toISOString().slice(0, 10) })}` : ""}` : t("pages.analytics.freePlan")}
        </span>
      </div>

      {billing === "return" && plan !== "PRO" && (
        <p role="status" className="rounded-lg bg-info-bg px-4 py-3 text-sm text-info">{t("pages.analytics.billing.waiting")}</p>
      )}
      {billing === "return" && plan === "PRO" && <p role="status" className="rounded-lg bg-success-bg px-4 py-3 text-sm text-success">{t("pages.analytics.billing.confirmed")}</p>}
      {billing === "cancelled" && <p role="status" className="rounded-lg bg-bg-subtle px-4 py-3 text-sm text-text-muted">{t("pages.analytics.billing.cancelled")}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {([
          [t("pages.analytics.liveProducts"), String(a.totals.products)],
          [t("pages.transparency.published"), String(a.totals.reviews)],
          [t("pages.analytics.avgRating"), a.totals.averageRating === null ? "—" : `${a.totals.averageRating} / 5`],
          [t("pages.transparency.verified"), a.totals.verifiedShare === null ? "—" : `${a.totals.verifiedShare}%`],
          [t("pages.analytics.clicksAll"), String(a.totals.clicks)],
        ] as const).map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-xs font-semibold text-text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-text">{value}</p>
          </div>
        ))}
      </div>

      {a.daily && a.perProduct ? (
        <>
          <section aria-labelledby="trend-h" className={card}>
            <h2 id="trend-h" className="text-base font-bold text-text">{t("pages.analytics.last30")}</h2>
            <p className="mt-1 text-xs text-text-muted">{t("pages.analytics.last30.body")}</p>
            <ol className="mt-4 flex h-40 items-end gap-1" aria-label={t("pages.analytics.dailyLabel")}>
              {a.daily.map((x) => (
                <li key={x.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={t("pages.analytics.dayTitle", { day: x.day, clicks: x.clicks, reviews: x.reviews })}>
                  <span className="w-full rounded-t bg-primary" style={{ height: `${Math.round((x.clicks / maxClicks) * 100)}%`, minHeight: x.clicks ? 2 : 0 }} />
                  <span className="text-[9px] tabular-nums text-text-muted">{x.reviews || ""}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 flex justify-between text-[10px] text-text-muted"><span>{a.daily[0]!.day}</span><span>{a.daily[a.daily.length - 1]!.day}</span></p>
          </section>

          <section aria-labelledby="pp-h" className={card}>
            <h2 id="pp-h" className="text-base font-bold text-text">{t("pages.analytics.byProduct")}</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-text-muted">
                  <tr><th className="py-2 pe-3">{t("pages.analytics.col.product")}</th><th className="py-2 pe-3">{t("pages.analytics.col.rating")}</th><th className="py-2 pe-3">{t("pages.analytics.col.reviews")}</th><th className="py-2 pe-3">{t("pages.analytics.col.reviews30")}</th><th className="py-2 pe-3">{t("pages.analytics.col.clicks")}</th><th className="py-2">{t("pages.analytics.col.clicks30")}</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {a.perProduct.map((p) => (
                    <tr key={p.id}>
                      <td className="max-w-[16rem] truncate py-2 pe-3 font-semibold">{p.status === "ACTIVE" ? <Link href={`/products/${p.slug}`} className="hover:text-link">{p.name}</Link> : p.name}</td>
                      <td className="py-2 pe-3 tabular-nums">{p.rating === null ? "—" : p.rating.toFixed(1)}</td>
                      <td className="py-2 pe-3 tabular-nums">{p.reviews}</td>
                      <td className="py-2 pe-3 tabular-nums">{p.reviews30}</td>
                      <td className="py-2 pe-3 tabular-nums">{p.clicks}</td>
                      <td className="py-2 tabular-nums">{p.clicks30}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className={card}>
          <h2 className="text-base font-bold text-text">{t("pages.analytics.pro.h2")}</h2>
          <p className="mt-1 max-w-reading text-sm text-text-muted">
            {t("pages.analytics.pro.body")} <Link href="/business/pricing" className="font-semibold text-link hover:underline">{t("pages.analytics.pro.compare")}</Link>
          </p>
          <div className="mt-4">
            {isOwner ? <PlanUpgradeButton sellerId={id} requested={!!row?.planRequestedAt} checkoutEnabled={!!safepayConfig()} /> : <p className="text-sm text-text-muted">{t("pages.analytics.askOwner")}</p>}
          </div>
        </section>
      )}
    </main>
  );
}
