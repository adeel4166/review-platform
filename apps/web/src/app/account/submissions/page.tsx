import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { db } from "@/server/db";
import { type MessageKey } from "@/i18n/en";
import { getT } from "@/i18n/server";
import { clock } from "@/server/m6-routes";
import { listMyCases } from "@/server/m6-ui";
import { pageUser } from "@/server/page-auth";
import { dateText } from "@/components/appeals/format";
import { Stars } from "@/components/Stars";

/** Plain-language review states (raw enums never reach the page). */
const REVIEW_STATUS: Record<string, { label: MessageKey; cls: string }> = {
  PENDING: { label: "pages.submissions.status.PENDING", cls: "bg-warning-bg text-warning" },
  PUBLISHED: { label: "pages.submissions.status.PUBLISHED", cls: "bg-success-bg text-success" },
  HIDDEN: { label: "pages.submissions.status.HIDDEN", cls: "bg-bg-subtle text-text-muted" },
  REJECTED: { label: "pages.submissions.status.REJECTED", cls: "bg-danger-bg text-danger" },
  REMOVED: { label: "pages.submissions.status.REMOVED", cls: "bg-danger-bg text-danger" },
};

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("submissions.h1")} · ${t("app.name")}` };
}

/** The author's own submissions with their moderation status ("Under review", hold expiry, decision links). */
export default async function SubmissionsPage() {
  const t = await getT();
  const user = await pageUser("/account/submissions");
  const [{ items }, reviews] = await Promise.all([
    listMyCases(db, user.id, clock.now()),
    db.review.findMany({
      where: { authorId: user.id, status: { not: "DELETED" } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, rating: true, title: true, status: true, createdAt: true, verifiedPurchaseAt: true, product: { select: { name: true, slug: true } } },
    }),
  ]);
  return (
    <main className="mx-auto max-w-[680px] px-4 py-6 md:px-6 md:py-10">
      <section aria-labelledby="my-reviews-h" className="mb-6 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h1 id="my-reviews-h" className="text-xl font-bold tracking-tight text-text">{t("pages.submissions.myReviews")}</h1>
        {reviews.length === 0 ? (
          <p className="mt-4 text-sm text-text-muted">{t("pages.submissions.empty")} <Link href="/products" className="font-semibold text-link hover:underline">{t("pages.submissions.findProduct")}</Link></p>
        ) : (
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border">
            {reviews.map((r) => {
              const known = REVIEW_STATUS[r.status];
              const st = known ? { label: t(known.label), cls: known.cls } : { label: r.status, cls: "bg-bg-subtle text-text-muted" };
              return (
                <li key={r.id}>
                  <Link href={`/products/${r.product.slug}#reviews`} className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-bg-subtle">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-text-muted">{r.product.name}</p>
                      <h2 className="truncate text-sm font-semibold text-text">{r.title}</h2>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                        <Stars value={r.rating} />
                        <span className={`rounded-full px-2 py-0.5 font-semibold ${st.cls}`}>{st.label}</span>
                        {r.verifiedPurchaseAt && <span className="rounded-full bg-primary-subtle px-2 py-0.5 font-semibold text-on-primary-subtle">{t("review.verifiedPurchase")}</span>}
                        <span>{dateText(r.createdAt.toISOString())}</span>
                      </p>
                    </div>
                    <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-bold tracking-tight text-text">{t("submissions.h1")}</h2>
        <p className="mt-1 text-xs text-text-muted">{t("pages.submissions.decisionsIntro")}</p>
        {items.length === 0 ? (
          <p className="mt-4 text-sm text-text-muted">{t("submissions.empty")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border">
            {items.map((c) => (
              <li key={c.id}>
                <Link href={`/decisions/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-bg-subtle">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-text">{c.title}</h2>
                    <p data-testid="submission-status" className="mt-0.5 text-xs text-text-muted">
                      {t(`submissions.status.${c.kind}`)}{c.holdExpiresAt ? ` · ${t("notice.holdUntil", { date: dateText(c.holdExpiresAt) })}` : ""}
                    </p>
                  </div>
                  <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
