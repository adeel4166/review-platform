"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";

type Check = "idle" | "checking" | "ok" | "taken" | "invalid";

/** Name, username (live availability check) and bio. Saving marks the setup done and refreshes the session cookie. */
export function WelcomeForm({ initial, done, next }: { initial: { displayName: string; handle: string; bio: string }; done: boolean; next: string }) {
  const t = useT();
  const [name, setName] = useState(initial.displayName);
  const [handle, setHandle] = useState(initial.handle);
  const [bio, setBio] = useState(initial.bio);
  const [check, setCheck] = useState<Check>("ok");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!done) return;
    // Already set up (e.g. in the app): refresh this browser's session cookie, then continue.
    void fetch("/api/me/onboarding/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .catch(() => null)
      .then(() => window.location.replace(next));
  }, [done, next]);

  useEffect(() => {
    const h = handle.trim().toLowerCase();
    if (h === initial.handle) { setCheck("ok"); return; }
    if (!/^[a-z0-9_]{3,32}$/.test(h)) { setCheck("invalid"); return; }
    setCheck("checking");
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/me/onboarding/handle?handle=${encodeURIComponent(h)}`, { signal: ctl.signal }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { valid?: boolean; available?: boolean } | null;
      if (!ctl.signal.aborted) setCheck(!body?.valid ? "invalid" : body.available ? "ok" : "taken");
    }, 350);
    return () => { ctl.abort(); clearTimeout(timer); };
  }, [handle, initial.handle]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || check !== "ok" || !name.trim()) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/me/onboarding", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: name.trim(), handle: handle.trim().toLowerCase(), bio: bio.trim() || null }),
    }).catch(() => null);
    if (res?.ok) { window.location.replace(next); return; } // full load: the refreshed session cookie is used everywhere
    const body = (await res?.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    if (body?.error?.code === "handle_taken") setCheck("taken");
    setError(body?.error?.message ?? t("welcome.err"));
    setBusy(false);
  }

  const hint = check === "taken" ? t("welcome.handle.taken") : check === "invalid" ? t("welcome.handle.invalid") : check === "ok" && handle.trim().toLowerCase() !== initial.handle ? t("welcome.handle.available") : t("welcome.handle.help");
  const field = "mt-1 block w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary";
  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <label className="block text-sm font-semibold text-text">
        {t("welcome.name")}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} required autoComplete="name" className={field} />
      </label>
      <label className="block text-sm font-semibold text-text">
        {t("welcome.handle")}
        <span className="mt-1 flex items-center rounded-lg border border-border bg-surface focus-within:ring-2 focus-within:ring-primary">
          <span aria-hidden="true" className="ps-3 text-sm text-text-muted">@</span>
          <input value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} maxLength={32} required autoCapitalize="none" autoComplete="username"
            aria-describedby="handle-hint" aria-invalid={check === "taken" || check === "invalid"} className="block w-full rounded-lg bg-transparent px-2 py-2.5 text-sm text-text focus:outline-none" />
        </span>
        <span id="handle-hint" aria-live="polite" className={`mt-1 block text-xs font-normal ${check === "taken" || check === "invalid" ? "text-danger" : check === "ok" ? "text-success" : "text-text-muted"}`}>{hint}</span>
      </label>
      <label className="block text-sm font-semibold text-text">
        {t("welcome.bio")}
        <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} className={field} />
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" disabled={busy || check !== "ok" || !name.trim()} className="apx-btn apx-btn-pill min-h-11 w-full px-5 text-sm disabled:opacity-60">
        {busy ? t("welcome.saving") : t("welcome.continue")}
      </button>
    </form>
  );
}
