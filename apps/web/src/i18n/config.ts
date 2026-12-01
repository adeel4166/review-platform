/**
 * Languages (Sprint 2B). The chosen language lives in the `rp_locale` cookie (set by the language switcher); without it the
 * browser's Accept-Language decides; English is the fallback. URLs stay the same in every language.
 */
export const LOCALES = ["en", "fr", "it", "de", "ur"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "rp_locale";

/** Shown in the switcher in each language's own name. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", fr: "Français", it: "Italiano", de: "Deutsch", ur: "اردو" };
export const RTL_LOCALES: ReadonlySet<Locale> = new Set<Locale>(["ur"]);

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** Cookie first, then the best Accept-Language match (q-values respected), then English. */
export function pickLocale(cookie: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookie)) return cookie;
  if (acceptLanguage) {
    const ranked = acceptLanguage
      .split(",")
      .map((part, i) => {
        const [tag, ...params] = part.trim().split(";");
        const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
        return { lang: (tag ?? "").toLowerCase().split("-")[0] ?? "", q: q ? Number(q.slice(2)) || 0 : 1, i };
      })
      .filter((x) => x.lang && x.q > 0)
      .sort((a, b) => b.q - a.q || a.i - b.i);
    for (const r of ranked) if (isLocale(r.lang)) return r.lang;
  }
  return DEFAULT_LOCALE;
}
