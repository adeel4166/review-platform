"use client";

import { useState } from "react";
import { ActionStatus, btnPrimary, field, useAdminAction } from "./actions";

export function StoreSearchSettings({ initial }: { initial: { enabled: boolean; dailyCredits: number } }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [limit, setLimit] = useState(String(initial.dailyCredits));
  async function save() {
    if (await run("/api/admin/store-search", "PUT", { enabled, dailyCredits: Math.max(0, Math.round(Number(limit) || 0)) })) setOk("Saved.");
  }
  return (
    <section className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-4 shadow-sm">
      {dialog}
      <label className="flex min-h-10 items-center gap-2 text-sm font-semibold text-text">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-5 w-5" />
        Search stores
      </label>
      <label className="block text-sm font-semibold text-text">Daily credit limit (one new search or product = 5)
        <input type="number" min={0} max={100000} value={limit} onChange={(e) => setLimit(e.target.value)} className={`${field} mt-1 w-40`} />
      </label>
      <button type="button" disabled={busy} onClick={save} className={btnPrimary}>Save</button>
      <ActionStatus error={error} ok={ok} />
    </section>
  );
}
