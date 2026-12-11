"use client";

import { useState } from "react";
import { Card } from "./ui";
import { ActionStatus, btnDanger, btnGhost, btnPrimary, field, useAdminAction } from "./actions";

/** Suspend (temporary), ban (permanent) or reactivate; every change needs a reason and is audited. */
export function UserStatusPanel({ userId, status, self, protectedStaff }: { userId: string; status: string; self: boolean; protectedStaff: boolean }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [reason, setReason] = useState("");
  const locked = self || protectedStaff || status === "DELETED";
  async function set(next: "ACTIVE" | "SUSPENDED" | "BANNED") {
    if (next === "BANNED" && !window.confirm("Ban this account permanently? They are signed out everywhere.")) return;
    const r = await run(`/api/admin/users/${userId}/status`, "POST", { status: next, reason });
    if (r) { setOk(`Status set to ${next}.`); setReason(""); }
  }
  async function revoke() {
    const r = await run<{ revoked: number }>(`/api/admin/users/${userId}/sessions/revoke`, "POST", {});
    if (r) setOk(`Signed out of ${r.revoked} session(s).`);
  }
  return (
    <Card title="Account status">
      {dialog}
      {locked ? (
        <p className="text-sm text-text-muted">{self ? "This is your own account." : status === "DELETED" ? "This account was deleted." : "Only a super admin can change a staff account."}</p>
      ) : (
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-text-muted">Reason (kept in the audit log)
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} className={`${field} mt-1 h-auto py-2`} placeholder="e.g. Review farm: 6 accounts on one network posting 5-star reviews" />
          </label>
          <div className="flex flex-wrap gap-2">
            {status !== "ACTIVE" && <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => set("ACTIVE")} className={btnPrimary}>Reactivate</button>}
            {status !== "SUSPENDED" && <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => set("SUSPENDED")} className={btnGhost}>Suspend</button>}
            {status !== "BANNED" && <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => set("BANNED")} className={btnDanger}>Ban</button>}
          </div>
        </div>
      )}
      <div className="mt-3 border-t border-border pt-3">
        <button type="button" disabled={busy || self} onClick={revoke} className={btnGhost}>Sign out everywhere</button>
      </div>
      <div className="mt-2"><ActionStatus error={error} ok={ok} /></div>
    </Card>
  );
}
