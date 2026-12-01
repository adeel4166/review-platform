import Link from "next/link";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { BrandWordmark } from "./BrandMark";

const linkClass = "inline-flex items-center text-[0.85rem] font-medium text-text-muted transition-colors hover:text-link motion-reduce:transition-none";

/** Slim ApexFans-style footer that lives at the bottom of the content column (the sidebar carries primary navigation). */
export async function SiteFooter() {
  const t = await getT();
  return (
    <footer className="mt-12 border-t border-border">
      <div className="mx-auto max-w-[1180px] px-4 py-8 md:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <Link href="/" aria-label={`${t("app.name")} home`} className="inline-flex items-center">
            <BrandWordmark className="!text-[1.1rem]" />
          </Link>
          <nav aria-label={t("footer.label")} className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link className={linkClass} href="/products">{t("footer.browse")}</Link>
            <Link className={linkClass} href="/compare">{t("compare.h1")}</Link>
            <Link className={linkClass} href="/trust/how-reviews-work">{t("footer.trust")}</Link>
            <Link className={linkClass} href="/business/pricing">{t("footer.sellers")}</Link>
            <Link className={linkClass} href="/help">{t("footer.help")}</Link>
            <Link className={linkClass} href="/about">{t("footer.about")}</Link>
            <Link className={linkClass} href="/contact">{t("footer.contact")}</Link>
          </nav>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border pt-5 text-xs text-text-muted">
          <p>{t("footer.copyright", { year: 2026 })} · <Link className="transition-colors hover:text-link" href="/terms">{t("footer.terms")}</Link> · <Link className="transition-colors hover:text-link" href="/privacy">{t("footer.privacy")}</Link> · <Link className="transition-colors hover:text-link" href="/transparency">{t("footer.transparency")}</Link> · <Link className="transition-colors hover:text-link" href="/report-content">{t("footer.reportIllegal")}</Link></p>
          <div className="flex items-center gap-4">
            <LanguageSwitcher />
            <p><Link className="font-medium transition-colors hover:text-link" href="/trust/how-reviews-work">{t("footer.moderated")}</Link></p>
          </div>
        </div>
      </div>
    </footer>
  );
}
