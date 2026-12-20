"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { t, type MessageKey } from "@/i18n/en";
import { ApiError, api } from "@/lib/upload";
import { StepUpFields, stepUp } from "../account/StepUpFields";
import { Dialog } from "../Dialog";
import { field, primaryBtn, secondaryBtn } from "../seller/ui";

export const ACTIONS = ["SELLER_SUSPENSION", "SELLER_REPLY_RESTRICTION", "USER_REPLY_RESTRICTION"] as const;
export type EnforcementKind = (typeof ACTIONS)[number];
export const pathFor = (k: EnforcementKind, id: string) =>
  k === "SELLER_SUSPENSION" ? `/api/admin/sellers/${id}/suspend` : k === "SELLER_REPLY_RESTRICTION" ? `/api/admin/sellers/${id}/reply-restriction` : `/api/admin/users/${id}/reply-restriction`;
export function validateEnforcement(v: { targetId: string; reasonCode: string; publicReason: string }): MessageKey | null {
  return !v.targetId.trim() ? "enf.err.target" : !/^[A-Z0-9_]{3,64}$/.test(v.reasonCode) ? "enf.err.code" : v.publicReason.trim().length < 3 ? "enf.err.reason" : null;
}

const EXPLAIN: Record<EnforcementKind, string> = {
  SELLER_REPLY_RESTRICTION: "The business stays on the site but cannot answer reviews.",
  SELLER_SUSPENSION: "All team members lose access to the business until it is lifted by another staff member.",
  USER_REPLY_RESTRICTION: "This person can no longer write replies for any business.",
};
const REASONS: [string, string][] = [
  ["POLICY_VIOLATION", "Broke the platform rules"], ["FAKE_REVIEWS", "Fake or bought reviews"], ["HARASSMENT", "Harassment or pressure on reviewers"],
  ["SPAM", "Spam"], ["MISLEADING_INFORMATION", "Misleading information"],
];
const box = "space-y-3 rounded-lg bg-surface p-4 shadow-sm md:p-5";
const step = "text-sm font-bold text-text";

interface Target { id: string; label: string; hint: string }

/** Search by name or email and pick the account, instead of typing an internal id. */
function TargetPicker({ kind, picked, onPick }: { kind: "user" | "seller"; picked: Target | null; onPick: (v: Target | null) => void }) {
  const [term, setTerm] = useState("");
  const [items, setItems] = useState<Target[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function search() {
    if (term.trim().length < 2) return;
    setBusy(true); setFailed(false);
    try { setItems((await api<{ items: Target[] }>(`/api/admin/targets?kind=${kind}&q=${encodeURIComponent(term.trim())}`)).items); }
    catch { setFailed(true); }
    setBusy(false);
  }
  if (picked) {
    return (
      <p className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary bg-primary-subtle p-3 text-sm">
        <span><strong>{picked.label}</strong> <span className="text-text-muted">{picked.hint}</span></span>
        <button type="button" className={secondaryBtn} onClick={() => { onPick(null); setItems(null); setTerm(""); }}>Change</button>
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <label htmlFor="enf-search" className="font-medium">{kind === "seller" ? "Business name" : "Name, username or email"}</label>
      <div className="flex gap-2">
        <input id="enf-search" value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} className={field} />
        <button type="button" disabled={busy || term.trim().length < 2} onClick={search} className={secondaryBtn}>Find</button>
      </div>
      {failed && <p role="alert" className="text-sm text-danger">Search failed. Try again.</p>}
      {items && !items.length && <p className="text-sm text-text-muted">Nobody found.</p>}
      {!!items?.length && (
        <ul className="divide-y divide-border rounded-md border border-border">
          {items.map((i) => (
            <li key={i.id}><button type="button" onClick={() => onPick(i)} className="w-full px-3 py-2 text-left text-sm hover:bg-bg-subtle"><strong>{i.label}</strong> <span className="text-text-muted">{i.hint}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Enforcement actions: reason code + public reason (statement of reasons), then a confirm dialog with step-up (destructive action, WCAG 3.3.4). */
export function EnforcementForm() {
  const router = useRouter();
  const [picked, setPicked] = useState<Target | null>(null);
  const [kind, setKind] = useState<EnforcementKind>("SELLER_REPLY_RESTRICTION");
  const [targetId, setTargetId] = useState("");
  const [reasonCode, setReasonCode] = useState("POLICY_VIOLATION");
  const [publicReason, setPublicReason] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  function review(e: React.FormEvent) {
    e.preventDefault();
    const bad = validateEnforcement({ targetId, reasonCode, publicReason });
    if (bad) { setErr(t(bad)); return; }
    setErr(""); setMsg(""); setConfirm(true);
  }
  async function issue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setErr("");
    try {
      await stepUp(String(fd.get("stepUpPassword") ?? ""), String(fd.get("stepUpCode") ?? "") || undefined);
      await api(pathFor(kind, targetId.trim()), { method: "POST", body: JSON.stringify({ reasonCode, publicReason: publicReason.trim(), ...(endsAt ? { endsAt: new Date(endsAt).toISOString() } : {}) }) });
      setConfirm(false); setMsg(t("enf.done")); setTargetId(""); setPicked(null); setPublicReason("");
      router.refresh();
    } catch (e2) { setErr(t(e2 instanceof ApiError && (e2.status === 401 || e2.status === 403) ? "enf.err.auth" : "enf.err.generic")); }
    setBusy(false);
  }
  return (
    <section aria-labelledby="enf-h">
      <h1 id="enf-h" className="text-2xl font-semibold">{t("enf.h1")}</h1>
      <p className="mt-2 max-w-reading text-text-muted">{t("enf.intro")}</p>
      <p role="status" className="mt-2 min-h-[1.5rem]">{msg}</p>
      <form onSubmit={review} noValidate className="mt-2 max-w-2xl space-y-3">
        {err && !confirm && <p role="alert" className="text-danger">{err}</p>}
        <fieldset className={box}>
          <legend className="sr-only">{t("enf.kind")}</legend>
          <p aria-hidden className={step}>1. {t("enf.kind")}</p>
          {ACTIONS.map((a) => (
            <label key={a} className={`flex cursor-pointer gap-3 rounded-md border p-3 ${kind === a ? "border-primary bg-primary-subtle" : "border-border"}`}>
              <input type="radio" name="enf-kind" value={a} checked={kind === a} onChange={() => { setKind(a); setPicked(null); setTargetId(""); }} />
              <span><span className="block text-sm font-semibold">{t(`enf.kind.${a}` as MessageKey)}</span><span className="block text-xs text-text-muted">{EXPLAIN[a]}</span></span>
            </label>
          ))}
        </fieldset>
        <div className={box}>
          <p className={step}>2. {t("enf.target")}</p>
          <TargetPicker key={kind} kind={kind === "USER_REPLY_RESTRICTION" ? "user" : "seller"} picked={picked} onPick={(v) => { setPicked(v); setTargetId(v?.id ?? ""); }} />
        </div>
        <div className={box}>
          <p className={step}>3. Why</p>
          <div><label htmlFor="enf-code" className="font-medium">{t("enf.code")}</label>
            <select id="enf-code" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} className={field}>{REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div><label htmlFor="enf-reason" className="font-medium">{t("enf.reason")}</label><textarea id="enf-reason" rows={3} maxLength={2000} value={publicReason} onChange={(e) => setPublicReason(e.target.value)} className={field} placeholder="Explain in plain words. The person reads this." /></div>
          <div><label htmlFor="enf-ends" className="font-medium">{t("enf.ends")}</label><input id="enf-ends" type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={field} /></div>
        </div>
        <button type="submit" className={primaryBtn} aria-haspopup="dialog">{t("enf.review")}</button>
      </form>
      {confirm && (
        <Dialog titleId="enf-title" title={t("enf.confirm.title")} onClose={() => setConfirm(false)}>
          <form onSubmit={issue} className="space-y-3">
            <p className="mt-2">{t("enf.confirm.body", { kind: t(`enf.kind.${kind}` as MessageKey), id: picked?.label ?? targetId })}</p>
            <StepUpFields idPrefix="enf" withCode />
            <p role="alert" className="text-danger">{err}</p>
            <div className="flex gap-2"><button type="submit" disabled={busy} className={primaryBtn}>{t("enf.confirm.go")}</button><button type="button" className={secondaryBtn} onClick={() => setConfirm(false)}>{t("appeal.cancel")}</button></div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
