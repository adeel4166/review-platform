import Link from "next/link";
import { addMs, systemClock } from "@rp/core";
import { db } from "@/server/db";
import { StaticPage } from "@/components/StaticPage";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `Transparency · ${t("app.name")}`, description: "Live numbers on how reviews are moderated and verified." };

const DAY = 24 * 60 * 60 * 1000;

/** Public moderation numbers (Trustpilot-style transparency), computed live from the database. Counts only, never personal data. */
export default async function TransparencyPage() {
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
    ["Published reviews", published.toLocaleString("en"), "Live on product pages now"],
    ["Verified purchases", pct(verified, published), `${verified.toLocaleString("en")} published reviews with a checked proof of purchase`],
    ["Not approved or removed", (rejected + removed).toLocaleString("en"), "Reviews that broke the rules (all time)"],
    ["Last 90 days", pct(rejected90, submitted90), `of ${submitted90.toLocaleString("en")} submitted reviews were not approved or removed`],
    ["Proofs checked", proofsChecked.toLocaleString("en"), `${proofsRejected.toLocaleString("en")} rejected as insufficient or not matching`],
  ];
  return (
    <StaticPage title="Transparency" intro="Live numbers on how reviews on this platform are moderated and verified. Updated on every visit.">
      <div className="grid gap-3 sm:grid-cols-2">
        {stats.map(([label, value, note]) => (
          <div key={label} className="rounded-lg bg-bg p-4">
            <p className="text-xs font-semibold text-text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-text">{value}</p>
            <p className="mt-1 text-xs text-text-muted">{note}</p>
          </div>
        ))}
      </div>
      <p>How these decisions are made is explained in <Link href="/trust/how-reviews-work">How reviews work</Link>.</p>
    </StaticPage>
  );
}
