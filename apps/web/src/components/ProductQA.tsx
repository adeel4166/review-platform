"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageCircleQuestion, Store } from "lucide-react";
import { ApiError, api } from "@/lib/upload";
import type { MessageKey } from "@/i18n/en";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/format";
import { ReportDialog } from "./ReportDialog";
import { field, primaryBtn, secondaryBtn } from "./seller/ui";

interface Author { handle: string; displayName: string }
export interface QaAnswer { id: string; body: string; asSeller: boolean; createdAt: string | Date; author: Author }
export interface QaQuestion { id: string; body: string; createdAt: string | Date; answersCount: number; status?: string; author: Author; answers: QaAnswer[] }

const day = (d: string | Date) => new Date(d).toISOString().slice(0, 10);
const ERR: Record<string, MessageKey> = {
  EMAIL_NOT_VERIFIED: "qa.err.EMAIL_NOT_VERIFIED",
  rate_limited: "qa.err.rate_limited",
  not_found: "qa.err.not_found",
  content_blocked: "qa.err.content_blocked",
};
const errText = (e: unknown, t: T) => {
  const code = e instanceof ApiError ? e.code ?? "" : "";
  const key = ERR[code];
  return key ? t(key) : e instanceof ApiError && e.message ? e.message : t("qa.err.generic");
};

/**
 * Product questions & answers (Sprint 2). Anyone can read; signed-in shoppers ask and answer; answers from the selling business are
 * labelled. New accounts' questions/answers wait for a moderator, so the form says so instead of showing them straight away.
 */
export function ProductQA({ productId, initial, total, signedIn, loginHref, viewerHandle = null }: { productId: string; initial: QaQuestion[]; total: number; signedIn: boolean; loginHref: string; viewerHandle?: string | null }) {
  const t = useT();
  /** No report button on your own question/answer (the API refuses self-reports anyway). */
  const canReport = (h: string) => !!h && h !== viewerHandle;
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [items, setItems] = useState(initial);
  const [answering, setAnswering] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");

  async function submitQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (ask.trim().length < 10) return setMsg({ ok: false, text: t("qa.err.questionShort") });
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ id: string; status: string }>(`/api/products/${encodeURIComponent(productId)}/questions`, { method: "POST", body: JSON.stringify({ body: ask.trim() }) });
      if (r.status === "PUBLISHED") {
        setItems((xs) => [{ id: r.id, body: ask.trim(), createdAt: new Date().toISOString(), answersCount: 0, author: { handle: "", displayName: t("qa.you") }, answers: [] }, ...xs]);
        setMsg({ ok: true, text: t("qa.ask.live") });
      } else {
        setItems((xs) => [{ id: r.id, body: ask.trim(), createdAt: new Date().toISOString(), answersCount: 0, status: "PENDING", author: { handle: "", displayName: t("qa.you") }, answers: [] }, ...xs]);
        setMsg({ ok: true, text: t("qa.ask.pending") });
      }
      setAsk("");
    } catch (e2) {
      setMsg({ ok: false, text: errText(e2, t) });
    }
    setBusy(false);
  }

  async function submitAnswer(q: QaQuestion) {
    if (answer.trim().length < 2) return setMsg({ ok: false, text: t("qa.err.answerEmpty") });
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ id: string; status: string; asSeller: boolean }>(`/api/products/${encodeURIComponent(productId)}/questions/${encodeURIComponent(q.id)}/answers`, { method: "POST", body: JSON.stringify({ body: answer.trim() }) });
      if (r.status === "PUBLISHED") {
        setItems((xs) => xs.map((x) => (x.id === q.id ? { ...x, answersCount: x.answersCount + 1, answers: [...x.answers, { id: r.id, body: answer.trim(), asSeller: r.asSeller, createdAt: new Date().toISOString(), author: { handle: "", displayName: t("qa.you") } }] } : x)));
        setMsg({ ok: true, text: t("qa.answer.live") });
      } else {
        setMsg({ ok: true, text: t("qa.answer.pending") });
      }
      setAnswer("");
      setAnswering(null);
    } catch (e2) {
      setMsg({ ok: false, text: errText(e2, t) });
    }
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      {signedIn ? (
        <form onSubmit={submitQuestion} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
          <label htmlFor="qa-ask" className="block font-semibold text-text">{t("qa.ask.label")}</label>
          <p id="qa-ask-h" className="text-sm text-text-muted">{t("qa.ask.hint")}</p>
          <textarea id="qa-ask" aria-describedby="qa-ask-h" rows={2} maxLength={500} value={ask} onChange={(e) => setAsk(e.target.value)} className={field} placeholder={t("qa.ask.placeholder")} />
          <div className="mt-3"><button type="submit" disabled={busy} className={primaryBtn}>{busy ? t("notice.sending") : t("qa.ask.submit")}</button></div>
        </form>
      ) : (
        <p className="rounded-lg bg-surface p-4 text-sm shadow-sm"><Link href={loginHref} className="font-semibold text-link underline">{t("qa.signIn")}</Link> {t("qa.signIn.rest")}</p>
      )}

      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>{msg.text}</p>}

      {items.length === 0 ? (
        <div className="rounded-lg bg-surface px-6 py-8 text-center shadow-sm">
          <MessageCircleQuestion aria-hidden="true" className="mx-auto h-6 w-6 text-text-muted" />
          <p className="mt-2 text-sm text-text-muted">{t("qa.empty")}</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {items.map((q) => (
            <li key={q.id} className="rounded-lg bg-surface p-4 shadow-sm sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-text"><span className="me-1.5 text-link">{t("qa.q")}</span>{q.body}</p>
                {canReport(q.author.handle) && <ReportDialog compact target="question" endpoint={`/api/products/${encodeURIComponent(productId)}/questions/${encodeURIComponent(q.id)}/reports`} reviewId={q.id} reviewTitle={t("qa.question.of", { handle: q.author.handle })} signedIn={signedIn} loginHref={loginHref} />}
              </div>
              <p className="mt-0.5 text-xs text-text-muted">{t("qa.askedBy", { who: q.author.handle ? `@${q.author.handle}` : t("qa.you.lower"), date: day(q.createdAt) })}</p>
              {q.status === "PENDING" && <p className="mt-2 inline-flex rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning">{t("qa.ownPending")}</p>}

              {q.answers.length > 0 && (
                <ul className="mt-3 space-y-3 border-s-2 border-border ps-4">
                  {q.answers.map((a) => (
                    <li key={a.id}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="whitespace-pre-line break-words text-sm text-text"><span className="me-1.5 font-semibold text-text-muted">{t("qa.a")}</span>{a.body}</p>
                        {canReport(a.author.handle) && <ReportDialog compact target="answer" endpoint={`/api/products/${encodeURIComponent(productId)}/questions/${encodeURIComponent(q.id)}/answers/${encodeURIComponent(a.id)}/reports`} reviewId={a.id} reviewTitle={t("qa.answer.of", { handle: a.author.handle })} signedIn={signedIn} loginHref={loginHref} />}
                      </div>
                      <p className="mt-0.5 text-xs text-text-muted">
                        {a.asSeller && <span className="me-1.5 inline-flex items-center gap-1 rounded-full bg-primary-subtle px-2 py-0.5 font-semibold text-on-primary-subtle"><Store aria-hidden="true" className="h-3 w-3" />{t("qa.fromBusiness")}</span>}
                        {a.author.handle ? `@${a.author.handle}` : t("qa.you")} · {day(a.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              {signedIn && (answering === q.id ? (
                <div className="mt-3">
                  <label htmlFor={`qa-a-${q.id}`} className="sr-only">{t("qa.answer.label")}</label>
                  <textarea id={`qa-a-${q.id}`} rows={2} maxLength={1000} value={answer} onChange={(e) => setAnswer(e.target.value)} className={field} placeholder={t("qa.answer.placeholder")} />
                  <div className="mt-2 flex gap-2">
                    <button type="button" disabled={busy} onClick={() => submitAnswer(q)} className={primaryBtn}>{busy ? t("notice.sending") : t("qa.answer.submit")}</button>
                    <button type="button" onClick={() => { setAnswering(null); setAnswer(""); }} className={secondaryBtn}>{t("qa.cancel")}</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => { setAnswering(q.id); setAnswer(""); setMsg(null); }} className="mt-3 text-sm font-semibold text-link hover:underline">{t("qa.answer.open")}</button>
              ))}
            </li>
          ))}
        </ul>
      )}
      {total > items.length && <p className="text-xs text-text-muted">{t("qa.showing", { count: items.length, total })}</p>}
    </div>
  );
}
