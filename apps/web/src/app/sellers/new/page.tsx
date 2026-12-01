import { redirect } from "next/navigation";
import { BadgeCheck, BarChart3, Package, Store } from "lucide-react";
import { auth } from "@/server/auth";
import { CreateSellerForm } from "@/components/seller/CreateSellerForm";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("pages.sellerNew.metaTitle")} · ${t("app.name")}` };
}

export default async function NewSellerPage() {
  const t = await getT();
  if (!(await auth())?.user?.id) redirect("/login?callbackUrl=/sellers/new");
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 md:px-6 md:py-12">

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Value Proposition Card */}
        <aside className="space-y-4 rounded-lg bg-surface p-6 shadow-sm lg:col-span-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-subtle text-link">
            <Store aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-text">{t("pages.sellerNew.h1")}</h1>
          <p className="text-sm leading-relaxed text-text-muted">
            {t("pages.sellerNew.intro")}
          </p>
          <ul className="space-y-3 border-t border-border pt-4 text-xs text-text-muted">
            <li className="flex items-start gap-2.5">
              <Package aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-link" />
              <span><strong className="text-text">{t("pages.sellerNew.f1.title")}</strong> {t("pages.sellerNew.f1.body")}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <BarChart3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-link" />
              <span><strong className="text-text">{t("pages.sellerNew.f2.title")}</strong> {t("pages.sellerNew.f2.body")}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <BadgeCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <span><strong className="text-text">{t("pages.sellerNew.f3.title")}</strong> {t("pages.sellerNew.f3.body")}</span>
            </li>
          </ul>
        </aside>

        {/* Right Clean Onboarding Form */}
        <section className="rounded-lg bg-surface p-6 shadow-sm lg:col-span-7 sm:p-7">
          <h2 className="text-lg font-bold tracking-tight text-text">{t("pages.sellerNew.h2")}</h2>
          <p className="mt-1 text-xs text-text-muted">{t("pages.sellerNew.h2.sub")}</p>
          <div className="mt-5">
            <CreateSellerForm />
          </div>
        </section>
      </div>
    </main>
  );
}
