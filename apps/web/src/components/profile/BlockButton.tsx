"use client";

import { useState } from "react";
import { Ban } from "lucide-react";
import { useT } from "@/i18n/client";

/** Block / unblock another member (PUT / DELETE /api/blocks/:userId). Blocking also stops them following you. */
export function BlockButton({ userId, handle, initiallyBlocked }: { userId: string; handle: string; initiallyBlocked: boolean }) {
  const t = useT();
  const [blocked, setBlocked] = useState(initiallyBlocked);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function toggle(next: boolean) {
    setBusy(true);
    setError(false);
    const res = await fetch(`/api/blocks/${encodeURIComponent(userId)}`, { method: next ? "PUT" : "DELETE", headers: { "Content-Type": "application/json" } }).catch(() => null);
    if (res?.ok) { setBlocked(next); setConfirming(false); } else setError(true);
    setBusy(false);
  }

  const small = "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold disabled:opacity-60";
  return (
    <div className="col-span-2 flex flex-wrap items-center gap-2 text-xs text-text-muted">
      {blocked ? (
        <>
          <span>{t("profile.block.blocked", { handle })}</span>
          <button type="button" disabled={busy} onClick={() => toggle(false)} className={`${small} bg-bg-subtle text-text hover:bg-border`}>{t("profile.block.unblock")}</button>
        </>
      ) : confirming ? (
        <>
          <span>{t("profile.block.confirm", { handle })}</span>
          <button type="button" disabled={busy} onClick={() => toggle(true)} className={`${small} bg-danger text-white hover:opacity-90`}>{t("profile.block.block")}</button>
          <button type="button" onClick={() => setConfirming(false)} className={`${small} bg-bg-subtle text-text hover:bg-border`}>{t("profile.block.cancel")}</button>
        </>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={`${small} text-text-muted hover:bg-bg-subtle hover:text-danger`}>
          <Ban aria-hidden="true" className="h-3.5 w-3.5" /> {t("profile.block.block")}
        </button>
      )}
      {error && <span role="alert" className="text-danger">{t("profile.block.error")}</span>}
    </div>
  );
}
