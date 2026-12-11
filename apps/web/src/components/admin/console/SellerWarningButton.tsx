"use client";

import { useState } from "react";
import { ActionStatus, btnDanger, btnGhost, field, useAdminAction } from "./actions";

/** Set / edit / clear a business's public consumer warning (step-up protected). */
export function SellerWarningButton({ sellerId, name, current }: { sellerId: string; name: string; current: string | null }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(current ?? "");
  async function save(value: string | null) {
    if (value === null && !window.confirm(`Remove the public warning from ${name}?`)) return;
    if (await run(`/api/admin/sellers/${sellerId}/warning`, "PUT", { text: value })) { setOk(value ? "Warning published." : "Warning removed."); setOpen(false); }
  }
  return (
    <div className="space-y-2">
      {dialog}
      {!open ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOpen(true)} className={btnGhost}>{current ? "Edit warning" : "Add warning"}</button>
          {current && <button type="button" disabled={busy} onClick={() => save(null)} className={btnGhost}>Remove</button>}
        </div>
      ) : (
        <div className="space-y-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={500} className={`${field} h-auto py-2`} placeholder="Shown publicly, e.g. We found evidence this business offered rewards for 5-star reviews." aria-label={`Warning text for ${name}`} />
          <div className="flex gap-2">
            <button type="button" disabled={busy || text.trim().length < 10} onClick={() => save(text.trim())} className={btnDanger}>Publish warning</button>
            <button type="button" onClick={() => setOpen(false)} className={btnGhost}>Cancel</button>
          </div>
        </div>
      )}
      <ActionStatus error={error} ok={ok} />
    </div>
  );
}
