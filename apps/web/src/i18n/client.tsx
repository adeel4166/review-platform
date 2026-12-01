"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { makeT, type Messages, type T } from "./format";

interface Ctx { locale: Locale; messages: Messages }
/** Without a provider (unit tests, isolated renders) everything is English. */
const LocaleContext = createContext<Ctx>({ locale: DEFAULT_LOCALE, messages: {} });

/** Root layout passes only the active language's messages, so each page carries one dictionary. */
export function LocaleProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: ReactNode }) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/** Client components: `const t = useT();` then use `t()` exactly like before. */
export function useT(): T {
  const { messages } = useContext(LocaleContext);
  return useMemo(() => makeT(messages), [messages]);
}

export function useLocale(): Locale {
  return useContext(LocaleContext).locale;
}
