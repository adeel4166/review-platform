import Link from "next/link";
import { Check } from "lucide-react";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.pricing.title")} · ${t("app.name")}`, description: t("pages.pricing.metaDescription") };
}

/** Public plan page: one subscription (monthly $10 or yearly $110, sold through Paddle) unlocks every business tool. */
export default async function BusinessPricingPage() {
  const t = await getT();
  const FEATURES = [
    t("pages.pricing.free.f1"), t("pages.pricing.free.f2"), t("pages.pricing.free.f3"), t("pages.pricing.free.f4"), t("pages.pricing.free.f5"),
    t("pages.pricing.pro.f2"), t("pages.pricing.pro.f3"), t("pages.pricing.pro.f4"), t("pages.pricing.pro.f5"),
  ];
  const col = "rounded-xl border border-border bg-surface p-6";
  return (
    <main className="mx-auto max-w-[920px] px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-bold tracking-tight text-text">{t("pages.pricing.title")}</h1>
      <p className="mt-2 max-w-reading text-text-muted">{t("pages.pricing.intro")}</p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <section className={col} aria-labelledby="monthly-h">
          <h2 id="monthly-h" className="text-lg font-bold">{t("billing.monthly")}</h2>
          <p className="mt-1 text-2xl font-bold">{t("billing.monthly.price")}</p>
        </section>
        <section className={`${col} ring-2 ring-primary`} aria-labelledby="yearly-h">
          <h2 id="yearly-h" className="text-lg font-bold">{t("billing.yearly")}</h2>
          <p className="mt-1 text-2xl font-bold">{t("billing.yearly.price")}</p>
          <p className="text-sm font-semibold text-success">{t("billing.yearly.save")}</p>
        </section>
      </div>
      <section className={`${col} mt-5`} aria-labelledby="features-h">
        <h2 id="features-h" className="text-lg font-bold">{t("pages.pricing.features.h2")}</h2>
        <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">{FEATURES.map((f) => <li key={f} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />{f}</li>)}</ul>
        <p className="mt-6 text-sm text-text-muted">{t("pages.pricing.cta")}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link href="/sellers/new" className="apx-btn apx-btn-pill inline-flex min-h-10 px-5 text-sm">{t("pages.about.business.link")}</Link>
          <Link href="/seller" className="apx-btn-soft inline-flex min-h-10 px-5 text-sm">{t("billing.openHub")}</Link>
        </div>
        <p className="mt-4 text-xs text-text-muted">{t("billing.note")}</p>
      </section>
      <p className="mt-6 text-xs text-text-muted">{t("pages.pricing.sponsored")} <Link href="/trust/how-reviews-work" className="font-semibold text-link hover:underline">{t("pages.link.howReviewsWork")}</Link></p>
    </main>
  );
}
