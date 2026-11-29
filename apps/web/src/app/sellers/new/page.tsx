import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck, BarChart3, Package, Store } from "lucide-react";
import { auth } from "@/server/auth";
import { CreateSellerForm } from "@/components/seller/CreateSellerForm";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `Brand & Seller Hub · ${t("app.name")}` };

export default async function NewSellerPage() {
  if (!(await auth())?.user?.id) redirect("/login?callbackUrl=/sellers/new");
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 md:px-6 md:py-12">
      <Link href="/account/profile" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
        <span>Back to settings</span>
      </Link>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Value Proposition Card */}
        <aside className="space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-xs lg:col-span-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-subtle text-primary">
            <Store aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-text">Launch your Brand Hub</h1>
          <p className="text-sm leading-relaxed text-text-muted">
            List your official products, respond to verified customer reviews, and track your brand&apos;s trust score in one dedicated dashboard.
          </p>
          <ul className="space-y-3 border-t border-border pt-4 text-xs text-text-muted">
            <li className="flex items-start gap-2.5">
              <Package aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span><strong className="text-text">Official Product Catalog:</strong> Publish products with optimized photography.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <BarChart3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span><strong className="text-text">Live Rating Tracking:</strong> Monitor ratings and review volume across every SKU.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <BadgeCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <span><strong className="text-text">Verified Brand Badge:</strong> Verify your domain or business email anytime after setup.</span>
            </li>
          </ul>
        </aside>

        {/* Right Clean Onboarding Form */}
        <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs lg:col-span-7 sm:p-7">
          <h2 className="text-lg font-bold tracking-tight text-text">Business details</h2>
          <p className="mt-1 text-xs text-text-muted">Provide accurate brand details so customers can recognize and trust your storefront.</p>
          <div className="mt-5">
            <CreateSellerForm />
          </div>
        </section>
      </div>
    </main>
  );
}
