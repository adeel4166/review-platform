import Link from "next/link";
import { addMs, systemClock } from "@rp/core";
import { db } from "@/server/db";
import { StaticPage } from "@/components/StaticPage";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("footer.transparency")} · ${t("app.name")}`, description: t("pages.transparency.metaDescription") };
}

const DAY = 24 * 60 * 60 * 1000;

/** Public moderation numbers (Trustpilot-style transparency), computed live from the database. Counts only, never personal data. */
export default async function TransparencyPage() {
  const t = await getT();
  const since = addMs(systemClock.now(), -90 * DAY);
  const count = (p: Promise<number>) => p.catch(() => 0);
  const [published, rejected, removed, verified, proofsChecked, proofsRejected, submitted90, rejected90] = await Promise.all([
    count(db.review.count({ where: { status: "PUBLISHED" } })),
    count(db.review.count({ where: { status: "REJECTED" } })),
    count(db.review.count({ where: { status: "REMOVED" } })),
    count(db.review.count({ where: { status: "PUBLISHED", verifiedPurchaseAt: { not: null } } })),
    count(db.purchaseProof.count({ where: { status: { in: ["VERIFIED", "REJECTED"] } } })),
    count(db.purchaseProof.count({ where: { status: "REJECTED" } })),
    count(db.review.count({ where: { createdAt: { gte: since } } })),
    count(db.review.count({ where: { createdAt: { gte: since }, status: { in: ["REJECTED", "REMOVED"] } } })),
  ]);
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : "—");
  const stats: [string, string, string][] = [
    [t("pages.transparency.published"), published.toLocaleString("en"), t("pages.transparency.published.note")],
    [t("pages.transparency.verified"), pct(verified, published), t("pages.transparency.verified.note", { count: verified.toLocaleString("en") })],
    [t("pages.transparency.removed"), (rejected + removed).toLocaleString("en"), t("pages.transparency.removed.note")],
    [t("pages.transparency.last90"), pct(rejected90, submitted90), t("pages.transparency.last90.note", { count: submitted90.toLocaleString("en") })],
    [t("pages.transparency.proofs"), proofsChecked.toLocaleString("en"), t("pages.transparency.proofs.note", { count: proofsRejected.toLocaleString("en") })],
  ];
  return (
    <StaticPage title={t("footer.transparency")} intro={t("pages.transparency.intro")}>
      <div className="grid gap-3 sm:grid-cols-2">
        {stats.map(([label, value, note]) => (
          <div key={label} className="rounded-lg bg-bg p-4">
            <p className="text-xs font-semibold text-text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-text">{value}</p>
            <p className="mt-1 text-xs text-text-muted">{note}</p>
          </div>
        ))}
      </div>
      <p>{t("pages.transparency.explained")} <Link href="/trust/how-reviews-work">{t("pages.link.howReviewsWork")}</Link>.</p>
    </StaticPage>
  );
}
