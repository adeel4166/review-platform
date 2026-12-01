"use client";

import { Globe } from "lucide-react";
import { LOCALES, LOCALE_COOKIE, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { useLocale, useT } from "@/i18n/client";

/**
 * Language picker (Sprint 2B). Saves the choice in the `rp_locale` cookie for a year (a preference you set yourself, so no
 * consent banner is needed) and reloads, so the whole page, including the text direction for Urdu, switches at once.
 */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  function change(next: Locale) {
    if (next === locale) return;
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    window.location.reload();
  }
  return (
    <label className={`inline-flex items-center gap-1.5 text-xs text-text-muted ${className}`}>
      <Globe aria-hidden="true" className="h-3.5 w-3.5" />
      <span className="sr-only">{t("locale.label")}</span>
      <select
        value={locale}
        onChange={(e) => change(e.target.value as Locale)}
        className="min-h-8 rounded-md border border-border bg-surface px-2 text-xs font-semibold text-text focus:outline-hidden focus:ring-2 focus:ring-primary"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</option>
        ))}
      </select>
    </label>
  );
}
