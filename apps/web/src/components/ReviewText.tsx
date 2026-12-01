"use client";

import { useState } from "react";
import { Languages, Minus, Plus } from "lucide-react";
import { useLocale, useT } from "@/i18n/client";
import { LOCALE_NAMES } from "@/i18n/config";
import { ApiError, api } from "@/lib/upload";
import { splitProsCons } from "@/lib/pros-cons";

/**
 * A review's title, text and pros/cons, plus "Translate to <language>" (Sprint 2B). The translation replaces the text in place,
 * is always labelled as made by AI, and "Show original" switches back. The control is hidden when the page language already is
 * the review's language. Translations are cached on the server per review version and language.
 */
export function ReviewText({ reviewId, title, body, language, headingId }: { reviewId: string; title: string; body: string; language?: string | null; headingId: string }) {
  const locale = useLocale();
  const t = useT();
  const [tr, setTr] = useState<{ title: string; body: string } | null>(null);
  const [showing, setShowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // Known language: offer translation when it differs. Unknown (older reviews): offer it only on non-English pages,
  // since most reviews are written in English.
  const sameLanguage = language ? language.toLowerCase().split("-")[0] === locale : locale === "en";
  const shown = showing && tr ? tr : { title, body };
  const { text, pros, cons } = splitProsCons(shown.body);

  async function translate() {
    if (tr) return setShowing(true);
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ title: string; body: string }>(`/api/reviews/${encodeURIComponent(reviewId)}/translate`, { method: "POST", body: JSON.stringify({ locale }) });
      setTr({ title: r.title, body: r.body });
      setShowing(true);
    } catch (e) {
      setErr(e instanceof ApiError && e.code === "rate_limited" ? t("translate.err.limit") : t("translate.err.generic"));
    }
    setBusy(false);
  }

  return (
    <>
      <h3 id={headingId} className="mt-1 text-lg font-semibold" lang={showing && tr ? locale : undefined}>{shown.title}</h3>
      <div lang={showing && tr ? locale : undefined}>
        <p className="mt-2 whitespace-pre-line break-words">{text}</p>
        {(pros.length > 0 || cons.length > 0) && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {pros.length > 0 && (
              <div className="rounded-md bg-success-bg px-3 py-2">
                <p className="text-xs font-bold uppercase tracking-wide text-success">{t("review.pros")}</p>
                <ul className="mt-1 space-y-0.5 text-sm text-text">{pros.map((p, i) => <li key={i} className="flex gap-1.5"><Plus aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />{p}</li>)}</ul>
              </div>
            )}
            {cons.length > 0 && (
              <div className="rounded-md bg-danger-bg px-3 py-2">
                <p className="text-xs font-bold uppercase tracking-wide text-danger">{t("review.cons")}</p>
                <ul className="mt-1 space-y-0.5 text-sm text-text">{cons.map((c, i) => <li key={i} className="flex gap-1.5"><Minus aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />{c}</li>)}</ul>
              </div>
            )}
          </div>
        )}
      </div>
      {!sameLanguage && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
          {showing && tr ? (
            <>
              <span className="inline-flex items-center gap-1"><Languages aria-hidden="true" className="h-3.5 w-3.5" />{t("translate.label", { lang: LOCALE_NAMES[locale] })}</span>
              <button type="button" onClick={() => setShowing(false)} className="font-semibold text-link hover:underline">{t("translate.original")}</button>
            </>
          ) : (
            <button type="button" onClick={translate} disabled={busy} className="inline-flex items-center gap-1 font-semibold text-link hover:underline disabled:opacity-60">
              <Languages aria-hidden="true" className="h-3.5 w-3.5" />{busy ? t("translate.busy") : t("translate.action", { lang: LOCALE_NAMES[locale] })}
            </button>
          )}
          {err && <span role="alert" className="text-danger">{err}</span>}
        </p>
      )}
    </>
  );
}
