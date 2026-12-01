import Link from "next/link";
import { Check } from "lucide-react";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.pricing.title")} · ${t("app.name")}`, description: t("pages.pricing.metaDescription") };
}

/** Public plan comparison. The Pro price comes from env PRO_PLAN_PRICE_LABEL (no invented prices); upgrades are requested in-app. */
export default async function BusinessPricingPage() {
  const t = await getT();
  const FREE = [t("pages.pricing.free.f1"), t("pages.pricing.free.f2"), t("pages.pricing.free.f3"), t("pages.pricing.free.f4"), t("pages.pricing.free.f5")];
  const PRO = [t("pages.pricing.pro.f1"), t("pages.pricing.pro.f2"), t("pages.pricing.pro.f3"), t("pages.pricing.pro.f4"), t("pages.pricing.pro.f5")];
  const price = process.env.PRO_PLAN_PRICE_LABEL?.trim();
  const col = "rounded-xl border border-border bg-surface p-6";
  return (
    <main className="mx-auto max-w-[920px] px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-bold tracking-tight text-text">{t("pages.pricing.title")}</h1>
      <p className="mt-2 max-w-reading text-text-muted">
        {t("pages.pricing.intro")}
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <section className={col} aria-labelledby="free-h">
          <h2 id="free-h" className="text-lg font-bold">{t("pages.pricing.free.h2")}</h2>
          <p className="mt-1 text-2xl font-bold">{t("pages.pricing.free.price")}</p>
          <ul className="mt-4 space-y-2 text-sm">{FREE.map((f) => <li key={f} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />{f}</li>)}</ul>
          <Link href="/sellers/new" className="apx-btn-soft mt-6 inline-flex min-h-10 px-5 text-sm">{t("pages.about.business.link")}</Link>
        </section>
        <section className={`${col} ring-2 ring-primary`} aria-labelledby="pro-h">
          <h2 id="pro-h" className="text-lg font-bold">Pro</h2>
          <p className="mt-1 text-2xl font-bold">{price || t("pages.pricing.pro.quote")}</p>
          <ul className="mt-4 space-y-2 text-sm">{PRO.map((f) => <li key={f} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-link" />{f}</li>)}</ul>
          <p className="mt-6 text-sm text-text-muted">{t("pages.pricing.pro.request.pre")} <strong>{t("pages.pricing.pro.request.where")}</strong>{t("pages.pricing.pro.request.post")}</p>
        </section>
      </div>
      <p className="mt-6 text-xs text-text-muted">{t("pages.pricing.sponsored")} <Link href="/trust/how-reviews-work" className="font-semibold text-link hover:underline">{t("pages.link.howReviewsWork")}</Link></p>
    </main>
  );
}
