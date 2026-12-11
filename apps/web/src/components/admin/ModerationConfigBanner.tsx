"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { ApiError, api } from "@/lib/upload";
import { StepUpFields, stepUp } from "../account/StepUpFields";
import { primaryBtn } from "../seller/ui";

interface ConfigState { activeVersion: string | null; everActivated: boolean; admins: number; canBootstrap: boolean }

/** QA C1/C2: shows whether AI moderation has an ACTIVE config; the only admin can activate the default config here (step-up). */
export function ModerationConfigBanner() {
  const [s, setS] = useState<ConfigState | null>(null);
  const [needStepUp, setNeedStepUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api<ConfigState>("/api/admin/config/moderation/bootstrap").then(setS, () => setS(null)); }, []);
  useEffect(load, [load]);

  async function activate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const pw = String(new FormData(e.currentTarget).get("stepUpPassword") ?? "");
      if (pw) await stepUp(pw);
      await api("/api/admin/config/moderation/bootstrap", { method: "POST", body: "{}" });
      setNeedStepUp(false); load();
    } catch (e2) {
      const code = e2 instanceof ApiError ? e2.code : "";
      if (code === "step_up_required" || code === "STEP_UP_REQUIRED") { setNeedStepUp(true); setErr("Confirm your password to continue."); }
      else setErr(code === "second_admin_available" || code === "bootstrap_closed" ? "Use an activation request below: another admin must approve it." : "Could not activate the config. Try again.");
    } finally { setBusy(false); }
  }

  if (!s) return null;
  if (s.activeVersion) {
    return (
      <p className="mt-3 flex items-center gap-2 rounded-lg bg-success-bg px-3 py-2 text-sm text-success" role="status">
        <CheckCircle2 aria-hidden className="h-4 w-4" /> AI moderation is on (config {s.activeVersion}).
      </p>
    );
  }
  return (
    <div className="mt-3 rounded-xl border border-danger/40 bg-danger-bg p-4 text-sm" role="alert">
      <p className="flex items-center gap-2 font-semibold text-danger"><AlertTriangle aria-hidden className="h-4 w-4" /> AI moderation is off: no active moderation config.</p>
      <p className="mt-1 text-text">Every new review and post waits for a human until a config is active.</p>
      {s.canBootstrap ? (
        <form onSubmit={activate} className="mt-3 space-y-2">
          <p className="text-text-muted">You are the only admin, so you can activate the default config yourself. This is recorded in the audit log; later changes need a second admin.</p>
          {needStepUp && <StepUpFields idPrefix="cfg-boot" />}
          <button type="submit" className={primaryBtn} disabled={busy}>{busy ? "Activating…" : "Activate default config"}</button>
          {err && <p className="text-danger">{err}</p>}
        </form>
      ) : (
        <p className="mt-2 text-text-muted">Request an activation below; another admin must approve it ({s.admins} admins on the team).</p>
      )}
    </div>
  );
}
