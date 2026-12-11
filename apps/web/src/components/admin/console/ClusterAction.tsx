"use client";

import { useState } from "react";
import { ActionStatus, btnDanger, btnGhost, field, useAdminAction } from "./actions";

/** Suspend every active account of a fraud cluster at once (reason required, step-up protected; staff accounts are skipped). */
export function ClusterAction({ userIds, label }: { userIds: string[]; label: string }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!userIds.length) return <span className="text-xs text-text-muted">All handled</span>;
  async function go() {
    if (!window.confirm(`Suspend ${userIds.length} account(s) (${label})?`)) return;
    const r = await run<{ changed: number; skipped: string[] }>("/api/admin/users/bulk-status", "POST", { userIds: userIds.slice(0, 100), status: "SUSPENDED", reason });
    if (r) { setOk(`Suspended ${r.changed}${r.skipped.length ? `, skipped ${r.skipped.length} (staff/protected)` : ""}.`); setOpen(false); }
  }
  return (
    <div className="min-w-48 space-y-2">
      {dialog}
      {open ? (
        <>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Reason (audit log)" className={field} aria-label="Reason" />
          <div className="flex gap-2">
            <button type="button" disabled={busy || reason.trim().length < 3} onClick={go} className={btnDanger}>Suspend {userIds.length}</button>
            <button type="button" onClick={() => setOpen(false)} className={btnGhost}>Cancel</button>
          </div>
        </>
      ) : <button type="button" onClick={() => setOpen(true)} className={btnGhost}>Suspend all ({userIds.length})</button>}
      <ActionStatus error={error} ok={ok} />
    </div>
  );
}
