"use client";

import { useState } from "react";
import { ActionStatus, btnDanger, btnGhost, btnPrimary, field, useAdminAction } from "./actions";

export type ContentKind = "review" | "post" | "comment" | "reply";
const REASONS: [string, string][] = [
  ["SPAM", "Spam"], ["FAKE_OR_MISLEADING", "Fake or misleading"], ["OFFENSIVE", "Offensive"], ["HARASSMENT", "Harassment"],
  ["PERSONAL_INFORMATION", "Personal information"], ["CONFLICT_OF_INTEREST", "Conflict of interest"], ["POLICY_OTHER", "Other rule"],
];

/** "Delete" for one piece of content: asks why (the author is told), then removes it from the site. */
export function RemoveButton({ kind, id }: { kind: ContentKind; id: string }) {
  const { run, busy, error, dialog } = useAdminAction();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("SPAM");
  const [reason, setReason] = useState("");

  async function remove() {
    const r = kind === "review"
      ? await run(`/api/admin/reviews/${id}/remove`, "POST", { reasonCode: code, publicReason: reason.trim() })
      : kind === "reply"
        ? await run(`/api/admin/replies/${id}/remove`, "POST", { reasonCode: code })
        : await run("/api/admin/social-moderation/decide", "POST", { kind: kind.toUpperCase(), id, decision: "REMOVE", reason: reason.trim() });
    if (r) setOpen(false);
  }

  if (!open) return <><button type="button" onClick={() => setOpen(true)} className={`${btnGhost} text-danger`}>Delete</button>{dialog}</>;
  return (
    <div className="w-full space-y-2 rounded-md border border-danger/40 bg-danger/5 p-3">
      {dialog}
      {(kind === "review" || kind === "reply") && (
        <select aria-label="Reason type" value={code} onChange={(e) => setCode(e.target.value)} className={field}>
          {REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      )}
      {kind !== "reply" && (
        <textarea aria-label="Reason the author will see" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} placeholder="Reason the author will see" className={`${field} h-auto py-2`} />
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy || (kind !== "reply" && reason.trim().length < 5)} onClick={remove} className={btnDanger}>Delete {kind}</button>
        <button type="button" onClick={() => setOpen(false)} className={btnGhost}>Cancel</button>
      </div>
      <ActionStatus error={error} ok={null} />
    </div>
  );
}

/** Puts a waiting or hidden post live. */
export function ApproveButton({ id }: { id: string }) {
  const { run, busy, error, dialog } = useAdminAction();
  return (
    <>
      {dialog}
      <button type="button" disabled={busy} onClick={() => run("/api/admin/social-moderation/decide", "POST", { kind: "POST", id, decision: "KEEP" })} className={btnPrimary}>Approve</button>
      <ActionStatus error={error} ok={null} />
    </>
  );
}

/** A reported review or reply: keep it (reports are dismissed) or delete it (the author is told why). */
export function ReportDecision({ caseId }: { caseId: string }) {
  const { run, busy, error, dialog } = useAdminAction();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("SPAM");
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-2">
      {dialog}
      {!open ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => run(`/api/admin/moderation/${caseId}/dismiss-reports`, "POST", {})} className={btnPrimary}>Keep it (nothing wrong)</button>
          <button type="button" onClick={() => setOpen(true)} className={`${btnGhost} text-danger`}>Delete</button>
        </div>
      ) : (
        <div className="space-y-2 rounded-md border border-danger/40 bg-danger/5 p-3">
          <select aria-label="Reason type" value={code} onChange={(e) => setCode(e.target.value)} className={field}>
            {REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <textarea aria-label="Reason the author will see" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} placeholder="Reason the author will see" className={`${field} h-auto py-2`} />
          <div className="flex gap-2">
            <button type="button" disabled={busy || reason.trim().length < 5} onClick={() => run(`/api/admin/moderation/${caseId}/remove`, "POST", { reasonCode: code, publicReason: reason.trim() })} className={btnDanger}>Delete from site</button>
            <button type="button" onClick={() => setOpen(false)} className={btnGhost}>Cancel</button>
          </div>
        </div>
      )}
      <ActionStatus error={error} ok={null} />
    </div>
  );
}

export interface EditField{ name: string; label: string; value: string | null; multiline?: boolean; max: number }

/** Profile edit form (user or business). Only changed fields are stored; the change is audited. */
export function EditProfile({ path, fields, avatarKept }: { path: string; fields: EditField[]; avatarKept?: boolean }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, f.value ?? ""])));
  const [removeAvatar, setRemoveAvatar] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(path, "PATCH", { ...values, ...(removeAvatar ? { removeAvatar: true } : {}) });
    if (r) { setOk("Saved."); setRemoveAvatar(false); }
  }
  return (
    <form onSubmit={save} className="space-y-3">
      {dialog}
      {fields.map((f) => (
        <label key={f.name} className="block text-xs font-semibold text-text-muted">{f.label}
          {f.multiline
            ? <textarea value={values[f.name]} maxLength={f.max} rows={3} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} className={`${field} mt-1 h-auto py-2`} />
            : <input value={values[f.name]} maxLength={f.max} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} className={`${field} mt-1`} />}
        </label>
      ))}
      {avatarKept && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={removeAvatar} onChange={(e) => setRemoveAvatar(e.target.checked)} />Remove profile photo</label>}
      <button type="submit" disabled={busy} className={btnPrimary}>Save changes</button>
      <ActionStatus error={error} ok={ok} />
    </form>
  );
}

/** Ends a running penalty early. */
export function LiftButton({ path }: { path: string }) {
  const { run, busy, error, dialog } = useAdminAction();
  return (
    <>
      {dialog}
      <button type="button" disabled={busy} onClick={() => window.confirm("End this penalty now?") && run(path, "POST", {})} className={btnGhost}>End now</button>
      <ActionStatus error={error} ok={null} />
    </>
  );
}
