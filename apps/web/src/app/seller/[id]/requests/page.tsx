import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { getSellerDashboard } from "@/server/seller-views";
import { listReviewRequests } from "@/server/seller-requests";
import { RequestForm } from "@/components/seller/growth/client";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/en";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("sg.nav.requests")} · ${t("app.name")}` };
}

const card = "rounded-lg bg-surface p-5 shadow-sm";

/** "Get reviews": email requests (single, pasted list, CSV) with one automatic reminder, and WhatsApp / SMS links. */
export default async function SellerRequestsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const t = await getT();
  const { id } = await params;
  const page = Math.max(1, Math.min(500, Number((await searchParams).page) || 1));
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/seller/${id}/requests`)}`);
  const actor = { id: s.user.id, role: s.user.role, twoFactor: s.user.twoFactor };
  const d = await getSellerDashboard(db, actor, id);
  if (!d) notFound();
  const [data, products] = await Promise.all([
    listReviewRequests(db, actor, id, page),
    db.product.findMany({ where: { sellerId: id, status: "ACTIVE" }, orderBy: { name: "asc" }, take: 300, select: { id: true, name: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <main className="mx-auto max-w-[1100px] space-y-6 px-4 py-6 md:px-6 md:py-8">
      <div>
        <Link href={`/seller/${id}`} className="text-sm font-semibold text-link hover:underline">← {d.seller.name}</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">{t("sg.req.h1")}</h1>
        <p className="mt-1 text-sm text-text-muted">{t("sg.req.intro")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        {([
          [t("sg.req.stat.requests"), String(data.stats.requests30)],
          [t("sg.req.stat.reviews"), String(data.stats.reviews30)],
          [t("sg.req.stat.conversion"), data.stats.conversion === null ? "—" : `${data.stats.conversion}%`],
          [t("sg.req.stat.left"), `${Math.max(0, data.limits.email - data.used.email)} / ${data.limits.email}`],
        ] as const).map(([label, value]) => (
          <div key={label} className={card}><p className="text-xs font-semibold text-text-muted">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums text-text">{value}</p></div>
        ))}
      </div>
      {data.plan === "FREE" && (
        <p className="rounded-md bg-primary-subtle px-4 py-3 text-sm text-on-primary-subtle">
          {t("sg.req.freeNote", { email: data.limits.email })} <Link href={`/seller/${id}/billing`} className="font-semibold underline">{t("sg.req.upgrade")}</Link>
        </p>
      )}

      <section className={card} aria-labelledby="new-h">
        <h2 id="new-h" className="text-base font-bold text-text">{t("sg.req.new")}</h2>
        <div className="mt-4"><RequestForm sellerId={id} products={products} canSend={d.canManage} /></div>
      </section>

      <section className={card} aria-labelledby="list-h">
        <h2 id="list-h" className="text-base font-bold text-text">{t("sg.req.list")}</h2>
        {data.items.length === 0 ? <p className="mt-3 text-sm text-text-muted">{t("sg.req.none")}</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-text-muted">
                <tr><th className="py-2 pe-3">{t("sg.req.col.customer")}</th><th className="py-2 pe-3">{t("sg.req.col.product")}</th><th className="py-2 pe-3">{t("sg.req.col.channel")}</th><th className="py-2 pe-3">{t("sg.req.col.status")}</th><th className="py-2">{t("sg.req.col.date")}</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pe-3">{r.customerName ? `${r.customerName} · ` : ""}<span className="text-text-muted">{r.email ?? "—"}</span></td>
                    <td className="py-2 pe-3">{r.product.name}</td>
                    <td className="py-2 pe-3">{r.channel === "EMAIL" ? t("sg.req.tabEmail") : t("sg.req.tabLink")}</td>
                    <td className="py-2 pe-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "REVIEWED" ? "bg-success-bg text-success" : "bg-bg-subtle text-text-muted"}`}>{t(`sg.req.st.${r.status}` as MessageKey)}</span></td>
                    <td className="py-2 tabular-nums text-text-muted">{r.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav className="mt-3 flex justify-between text-xs">
            {page > 1 ? <Link href={`?page=${page - 1}`} className="font-semibold text-link">← {t("sg.prev")}</Link> : <span />}
            <span className="tabular-nums text-text-muted">{page} / {pages}</span>
            {page < pages ? <Link href={`?page=${page + 1}`} className="font-semibold text-link">{t("sg.next")} →</Link> : <span />}
          </nav>
        )}
      </section>
    </main>
  );
}
