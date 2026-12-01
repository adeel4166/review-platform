"use client";

import { useState } from "react";
import { t, type MessageKey } from "@/i18n/en";
import { ApiError, api } from "@/lib/upload";
import { REPORT_REASON_LIST } from "./ReportDialog";
import { field, primaryBtn } from "./seller/ui";
import { TurnstileWidget } from "./TurnstileWidget";

/** Reasons that make sense for a legal notice about a page (the rest stay on the per-item Report button). */
const NOTICE_REASONS = REPORT_REASON_LIST.filter((r) => r !== "OFF_TOPIC" && r !== "CONFLICT_OF_INTEREST");

/**
 * DSA Art. 16 notice form: open to everyone, also without an account. Asks for the exact link, a sufficiently explained reason,
 * optional name/email (so we can tell the sender what we decided), and a good-faith statement. Shows the reference on success.
 */
export function NoticeForm({ initialUrl = "", captchaSiteKey = null }: { initialUrl?: string; captchaSiteKey?: string | null }) {
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const [url, setUrl] = useState(initialUrl);
  const [reason, setReason] = useState("");
  const [explanation, setExplanation] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [goodFaith, setGoodFaith] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ reference: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return setErr("Paste the link of the page.");
    if (!reason) return setErr("Choose what is wrong with the content.");
    if (explanation.trim().length < 20) return setErr("Explain why the content is illegal (at least 20 characters).");
    if (!goodFaith) return setErr("Confirm that your notice is accurate and made in good faith.");
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ reference: string }>("/api/notices", {
        method: "POST",
        body: JSON.stringify({ url: url.trim(), reason, explanation: explanation.trim(), goodFaith: true, ...(name.trim() ? { name: name.trim() } : {}), ...(email.trim() ? { email: email.trim() } : {}), ...(captchaToken ? { captchaToken } : {}) }),
      });
      setDone({ reference: r.reference });
    } catch (e2) {
      const code = e2 instanceof ApiError ? e2.code : "";
      setErr(code === "rate_limited" ? "Too many notices from this connection today. Please try again tomorrow."
        : code === "invalid_url" ? "Enter the full link of a page on this site."
        : code === "captcha_failed" ? "Please complete the security check and try again."
        : e2 instanceof ApiError && e2.message ? e2.message : "Could not send the notice. Please try again.");
    }
    setBusy(false);
    setCaptchaReset((n) => n + 1);
  }

  if (done) {
    return (
      <div role="status" className="rounded-lg bg-success-bg px-4 py-4 text-success">
        <p className="font-semibold">We received your notice.</p>
        <p className="mt-1 text-sm">Reference: <span className="font-mono">{done.reference}</span>. Our team reviews it and acts without undue delay. {email.trim() ? "We will email you our decision." : ""}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="nf-url" className="block font-medium">Link to the content</label>
        <input id="nf-url" type="url" inputMode="url" value={url} maxLength={500} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/p/…" className={field} />
      </div>
      <fieldset>
        <legend className="font-medium">What is wrong with it?</legend>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {NOTICE_REASONS.map((r) => (
            <label key={r} className="flex min-h-target items-center gap-2">
              <input type="radio" name="nf-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="h-5 w-5" />
              {t(`report.reason.${r}` as MessageKey)}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="nf-exp" className="block font-medium">Why is it illegal?</label>
        <p id="nf-exp-h" className="text-sm text-text-muted">Explain clearly, and name the law or right involved if you can (for example your copyright or personal data).</p>
        <textarea id="nf-exp" aria-describedby="nf-exp-h" rows={5} maxLength={2000} value={explanation} onChange={(e) => setExplanation(e.target.value)} className={field} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="nf-name" className="block font-medium">Your name <span className="font-normal text-text-muted">(optional)</span></label>
          <input id="nf-name" value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor="nf-email" className="block font-medium">Your email <span className="font-normal text-text-muted">(optional)</span></label>
          <input id="nf-email" type="email" value={email} maxLength={254} autoComplete="email" onChange={(e) => setEmail(e.target.value)} className={field} />
        </div>
      </div>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={goodFaith} onChange={(e) => setGoodFaith(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
        <span>I believe in good faith that the information and claims in this notice are accurate and complete.</span>
      </label>
      <TurnstileWidget siteKey={captchaSiteKey} onToken={setCaptchaToken} resetKey={captchaReset} />
      <p role="alert" className="text-danger">{err}</p>
      <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Sending…" : "Send notice"}</button>
    </form>
  );
}
