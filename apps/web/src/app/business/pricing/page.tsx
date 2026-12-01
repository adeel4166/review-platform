import Link from "next/link";
import { Check } from "lucide-react";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `Plans for businesses · ${t("app.name")}`, description: "Free and Pro plans for businesses. Plans never change reviews, ratings or review order." };

const FREE = ["List products with a link to your store", "Reply publicly to reviews", "Invite customers to review", "Review widget for your website", "Totals: reviews, rating, verified share, clicks"];
const PRO = ["Everything in Free", "30-day trends: store clicks and new reviews per day", "Per-product performance table", "Eligible for clearly labelled Sponsored placement", "Priority support"];

/** Public plan comparison. The Pro price comes from env PRO_PLAN_PRICE_LABEL (no invented prices); upgrades are requested in-app. */
export default function BusinessPricingPage() {
  const price = process.env.PRO_PLAN_PRICE_LABEL?.trim();
  const col = "rounded-xl border border-border bg-surface p-6";
  return (
    <main className="mx-auto max-w-[920px] px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-bold tracking-tight text-text">Plans for businesses</h1>
      <p className="mt-2 max-w-reading text-text-muted">
        Start free. Upgrade when you want deeper insight. Whatever you pay, your reviews, ratings and their order stay exactly the same:
        businesses can never buy better reviews or hide bad ones.
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <section className={col} aria-labelledby="free-h">
          <h2 id="free-h" className="text-lg font-bold">Free</h2>
          <p className="mt-1 text-2xl font-bold">Free forever</p>
          <ul className="mt-4 space-y-2 text-sm">{FREE.map((f) => <li key={f} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />{f}</li>)}</ul>
          <Link href="/sellers/new" className="apx-btn-soft mt-6 inline-flex min-h-10 px-5 text-sm">Set up your business</Link>
        </section>
        <section className={`${col} ring-2 ring-primary`} aria-labelledby="pro-h">
          <h2 id="pro-h" className="text-lg font-bold">Pro</h2>
          <p className="mt-1 text-2xl font-bold">{price || "Request a quote"}</p>
          <ul className="mt-4 space-y-2 text-sm">{PRO.map((f) => <li key={f} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-link" />{f}</li>)}</ul>
          <p className="mt-6 text-sm text-text-muted">Business owners can request Pro from <strong>Seller Hub → Analytics</strong>. We confirm payment details and switch the plan on.</p>
        </section>
      </div>
      <p className="mt-6 text-xs text-text-muted">Sponsored placements appear only in a separate row marked &quot;Sponsored&quot; and are never mixed into rankings or reviews. <Link href="/trust/how-reviews-work" className="font-semibold text-link hover:underline">How reviews work</Link></p>
    </main>
  );
}
