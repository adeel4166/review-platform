import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getSellerDashboard } from "@/server/seller-views";
import { effectivePlan, sellerAnalytics } from "@/server/business-plans";
import { PlanUpgradeButton } from "@/components/seller/PlanUpgradeButton";
import { safepayConfig } from "@/server/billing/safepay";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `Business analytics · ${t("app.name")}` };

const card = "rounded-lg bg-surface p-5 shadow-sm";

/** Business analytics: totals for every plan, 30-day trends and per-product numbers on Pro. Members of the business only. */
export default async function SellerAnalyticsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ billing?: string }> }) {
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
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">Analytics</h1>
          <p className="mt-1 text-sm text-text-muted">Counted from moderated public reviews and real shopper clicks (bots and repeat clicks excluded).</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${plan === "PRO" ? "bg-primary text-on-primary" : "bg-bg-subtle text-text-muted"}`}>
          {plan === "PRO" ? `Pro${row?.planUntil ? ` · until ${row.planUntil.toISOString().slice(0, 10)}` : ""}` : "Free plan"}
        </span>
      </div>

      {billing === "return" && plan !== "PRO" && (
        <p role="status" className="rounded-lg bg-info-bg px-4 py-3 text-sm text-info">Thanks! We are waiting for Safepay to confirm your payment. Pro switches on automatically within a few minutes; refresh this page to check.</p>
      )}
      {billing === "return" && plan === "PRO" && <p role="status" className="rounded-lg bg-success-bg px-4 py-3 text-sm text-success">Payment confirmed. Welcome to Pro!</p>}
      {billing === "cancelled" && <p role="status" className="rounded-lg bg-bg-subtle px-4 py-3 text-sm text-text-muted">Checkout cancelled. You have not been charged.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {([
          ["Live products", String(a.totals.products)],
          ["Published reviews", String(a.totals.reviews)],
          ["Average rating", a.totals.averageRating === null ? "—" : `${a.totals.averageRating} / 5`],
          ["Verified purchases", a.totals.verifiedShare === null ? "—" : `${a.totals.verifiedShare}%`],
          ["Store clicks (all time)", String(a.totals.clicks)],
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
            <h2 id="trend-h" className="text-base font-bold text-text">Last 30 days</h2>
            <p className="mt-1 text-xs text-text-muted">Store clicks per day (bars) and newly published reviews (number under each day).</p>
            <ol className="mt-4 flex h-40 items-end gap-1" aria-label="Daily store clicks">
              {a.daily.map((x) => (
                <li key={x.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${x.day}: ${x.clicks} clicks, ${x.reviews} reviews`}>
                  <span className="w-full rounded-t bg-primary" style={{ height: `${Math.round((x.clicks / maxClicks) * 100)}%`, minHeight: x.clicks ? 2 : 0 }} />
                  <span className="text-[9px] tabular-nums text-text-muted">{x.reviews || ""}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 flex justify-between text-[10px] text-text-muted"><span>{a.daily[0]!.day}</span><span>{a.daily[a.daily.length - 1]!.day}</span></p>
          </section>

          <section aria-labelledby="pp-h" className={card}>
            <h2 id="pp-h" className="text-base font-bold text-text">By product</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-text-muted">
                  <tr><th className="py-2 pe-3">Product</th><th className="py-2 pe-3">Rating</th><th className="py-2 pe-3">Reviews</th><th className="py-2 pe-3">Reviews (30 d)</th><th className="py-2 pe-3">Clicks</th><th className="py-2">Clicks (30 d)</th></tr>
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
          <h2 className="text-base font-bold text-text">See trends with Pro</h2>
          <p className="mt-1 max-w-reading text-sm text-text-muted">
            Pro adds daily store clicks and reviews for the last 30 days and a breakdown per product. Your reviews, ratings and their order
            are never affected by your plan. <Link href="/business/pricing" className="font-semibold text-link hover:underline">Compare plans</Link>
          </p>
          <div className="mt-4">
            {isOwner ? <PlanUpgradeButton sellerId={id} requested={!!row?.planRequestedAt} checkoutEnabled={!!safepayConfig()} /> : <p className="text-sm text-text-muted">Ask the business owner to upgrade.</p>}
          </div>
        </section>
      )}
    </main>
  );
}
