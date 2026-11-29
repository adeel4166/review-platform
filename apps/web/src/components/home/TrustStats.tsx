import Link from "next/link";
import { ArrowRight, BadgeCheck, Package, ShieldCheck, Star } from "lucide-react";
import { db } from "@/server/db";
import { getHomeStats } from "@/server/home-stats";
import { t } from "@/i18n/en";

const fmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** Real aggregates; when the query fails or a number is meaningless we show "—" (never fabricate). Static: no count-up. */
export async function TrustStats() {
  const s = await getHomeStats(db);
  const pct = s && s.reviewsPublished > 0 ? `${Math.round((s.verifiedReviews / s.reviewsPublished) * 100)}%` : null;
  const items = [
    { icon: BadgeCheck, label: t("home.stats.verified"), value: s ? fmt.format(s.verifiedReviews) : null },
    { icon: Package, label: t("home.stats.products"), value: s ? fmt.format(s.productsReviewed) : null },
    { icon: ShieldCheck, label: t("home.stats.moderated"), value: pct },
    { icon: Star, label: t("home.stats.rating"), value: s?.averageRating != null ? Number(s.averageRating).toFixed(1) : null },
  ];
  return (
    <section aria-labelledby="home-stats" className="border-y border-border bg-bg-subtle">
      <div className="mx-auto max-w-content px-4 py-12 md:px-6 lg:px-8">
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-accent">Live platform integrity</p>
              <h2 id="home-stats" className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{t("home.stats.title")}</h2>
            </div>
            <Link href="/trust/verified-purchases" className="inline-flex min-h-target items-center gap-1.5 text-sm font-semibold text-link hover:underline">
              {t("home.stats.link")}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {items.map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border border-border bg-bg-subtle/60 p-5">
                <span aria-hidden="true" className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-subtle text-on-accent-subtle">
                  <Icon className="h-5 w-5" />
                </span>
                <dd className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-text">
                  <bdi>{value ?? <><span aria-hidden="true">—</span><span className="sr-only">{t("home.stats.na")}</span></>}</bdi>
                </dd>
                <dt className="mt-1 text-sm font-medium text-text-muted">{label}</dt>
              </div>
            ))}
          </dl>
          {s && (
            <p className="mt-5 text-xs text-text-muted">
              <span>{t("home.stats.asOf", { date: s.asOf })}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function TrustStatsFallback() {
  return <div aria-hidden="true" className="min-h-64 bg-bg-subtle" />;
}
