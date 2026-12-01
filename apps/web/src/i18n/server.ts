import { cache } from "react";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, RTL_LOCALES, pickLocale, type Locale } from "./config";
import { makeT, type T } from "./format";
import { MESSAGES } from "./messages";

/** The request's language (cookie, then Accept-Language, then English). Cached per request; English outside a request (tests, jobs). */
export const getLocale = cache(async (): Promise<Locale> => {
  try {
    const [c, h] = await Promise.all([cookies(), headers()]);
    return pickLocale(c.get(LOCALE_COOKIE)?.value, h.get("accept-language"));
  } catch {
    return DEFAULT_LOCALE;
  }
});

/** Server components: `const t = await getT();` then use `t()` exactly like before. */
export async function getT(): Promise<T> {
  return makeT(MESSAGES[await getLocale()]);
}

export const dirFor = (l: Locale): "rtl" | "ltr" => (RTL_LOCALES.has(l) ? "rtl" : "ltr");
