"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { ApiError, api } from "@/lib/upload";

const MESSAGES: Record<string, string> = {
  TWO_FACTOR_REQUIRED: "Verify your second factor first.",
  validation_error: "Check the values and try again.",
  not_found: "Not found (it may have been deleted).",
  self_action: "You cannot do this to your own account.",
  staff_protected: "Only a super admin can change a staff account.",
  slug_taken: "That slug is already used.",
  category_cycle: "A category cannot sit inside itself.",
  category_has_children: "Move or delete its sub-categories first.",
  category_not_empty: "This category still has products: choose where to move them.",
  product_merged: "This product was already merged.",
  target_not_active: "You can only merge into a live (ACTIVE) product.",
  merge_conflict: "Some reviews could not be moved. Remove them first.",
  product_has_history: "This product has reviews or other history, so it cannot be deleted. Set its status to REMOVED instead.",
  invalid_url: "That is not a safe public store address. Use the full link, e.g. https://www.amazon.com/dp/...",
  deleted: "This account was deleted.",
  invalid_credentials: "Wrong password or code.",
};
export const errorText = (e: unknown) => (e instanceof ApiError ? MESSAGES[e.code] ?? `Failed (${e.code}).` : "Failed. Please try again.");

type Run = <T = unknown>(path: string, method: string, body?: unknown) => Promise<T | null>;

/**
 * Calls an admin API. If the server asks for a fresh re-authentication (401 STEP_UP_REQUIRED), a dialog asks for the password
 * and authenticator code, re-authenticates, and retries once. Refreshes the server-rendered page after success.
 */
export function useAdminAction(): { run: Run; busy: boolean; error: string | null; ok: string | null; setOk: (s: string | null) => void; dialog: ReactNode } {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const askStepUp = () => new Promise<boolean>((resolve) => { resolver.current = resolve; setAsking(true); });

  const run: Run = useCallback(async <T,>(path: string, method: string, body?: unknown) => {
    setBusy(true); setError(null); setOk(null);
    const call = () => api<T>(path, { method, body: JSON.stringify(body ?? {}) });
    try {
      let out: T;
      try {
        out = await call();
      } catch (e) {
        if (!(e instanceof ApiError && e.code === "STEP_UP_REQUIRED")) throw e;
        if (!(await askStepUp())) { setBusy(false); return null; }
        out = await call();
      }
      router.refresh();
      return out;
    } catch (e) {
      setError(errorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, [router]);

  const finish = (v: boolean) => { setAsking(false); resolver.current?.(v); resolver.current = null; };
  const dialog = asking ? <StepUpDialog onDone={finish} /> : null;
  return { run, busy, error, ok, setOk, dialog };
}

function StepUpDialog({ onDone }: { onDone: (ok: boolean) => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setErr(null);
    try {
      const code = String(fd.get("code") ?? "").trim();
      await api("/api/auth/step-up", { method: "POST", body: JSON.stringify({ password: String(fd.get("password") ?? ""), ...(code ? { code } : {}) }) });
      onDone(true);
    } catch (x) {
      setErr(errorText(x));
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="stepup-h">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-xl bg-surface p-5 shadow-xl">
        <h2 id="stepup-h" className="text-base font-bold text-text">Confirm it&apos;s you</h2>
        <p className="text-sm text-text-muted">This action needs a fresh sign-in check (valid for 10 minutes).</p>
        <label className="block text-sm font-semibold">Password<input name="password" type="password" autoComplete="current-password" required className="mt-1 h-10 w-full rounded-md border border-border bg-bg px-3" /></label>
        <label className="block text-sm font-semibold">Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className="mt-1 h-10 w-full rounded-md border border-border bg-bg px-3" /></label>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => onDone(false)} className="h-9 rounded-full px-4 text-sm font-semibold text-link">Cancel</button>
          <button type="submit" disabled={busy} className="h-9 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">{busy ? "Checking…" : "Continue"}</button>
        </div>
      </form>
    </div>
  );
}

/** Inline result line for an action (error or success). */
export function ActionStatus({ error, ok }: { error: string | null; ok: string | null }) {
  if (error) return <p role="alert" className="text-sm text-danger">{error}</p>;
  if (ok) return <p role="status" className="text-sm text-success">{ok}</p>;
  return null;
}

export const btn = "inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-semibold disabled:opacity-60";
export const btnPrimary = `${btn} bg-primary text-on-primary`;
export const btnDanger = `${btn} bg-danger text-white`;
export const btnGhost = `${btn} border border-border text-text hover:bg-bg-subtle`;
export const field = "h-9 w-full rounded-md border border-border bg-bg px-3 text-sm text-text focus:outline-hidden focus:ring-2 focus:ring-primary";
