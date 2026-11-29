import Link from "next/link";
import { t } from "@/i18n/en";
import { BrandMark } from "./BrandMark";

const linkClass = "inline-flex items-center text-xs text-text-muted transition-colors hover:text-text hover:underline motion-reduce:transition-none";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border bg-bg pb-20 md:pb-8">
      <div className="mx-auto max-w-[1040px] px-4 py-8 md:px-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-text">
            <BrandMark className="h-5 w-5 text-text" />
            <span>{t("app.name")}</span>
          </Link>
          <nav aria-label={t("footer.label")} className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link className={linkClass} href="/products">{t("footer.browse")}</Link>
            <Link className={linkClass} href="/compare">{t("compare.h1")}</Link>
            <Link className={linkClass} href="/trust/verified-purchases">{t("footer.trust")}</Link>
            <Link className={linkClass} href="/seller">{t("footer.sellers")}</Link>
            <Link className={linkClass} href="/appeals/new">{t("footer.appeals")}</Link>
          </nav>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-text-muted">
          <p>{t("footer.copyright", { year: 2026 })}</p>
          <p><Link className="hover:text-text hover:underline" href="/trust/verified-purchases">{t("footer.moderated")}</Link></p>
        </div>
      </div>
    </footer>
  );
}
