"use client";

import { useState } from "react";
import Link from "next/link";

/**
 * "Continue with Google". Starts the Auth.js OAuth flow with a CSRF token and follows the returned Google URL (a fetch + full
 * navigation, so the CSP `form-action 'self'` is respected). After Google, /login/continue sends 2FA users to the second step.
 */
export function GoogleSignInButton({ callbackUrl }: { callbackUrl: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function start() {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const csrf = (await (await fetch("/api/auth/csrf")).json()) as { csrfToken: string };
      const res = await fetch("/api/auth/signin/google", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Auth-Return-Redirect": "1" },
        body: new URLSearchParams({ csrfToken: csrf.csrfToken, callbackUrl: `/login/continue?next=${encodeURIComponent(callbackUrl)}` }),
      });
      const { url } = (await res.json()) as { url?: string };
      if (!res.ok || !url) throw new Error("no url");
      window.location.assign(url);
    } catch {
      setErr("Google sign-in is not available right now. Please use your email and password.");
      setBusy(false);
    }
  }

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={start}
        aria-disabled={busy}
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-border bg-surface px-4 text-sm font-semibold text-text shadow-sm transition-colors hover:bg-bg-subtle"
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      <p className="mt-2 text-center text-xs text-text-muted">
        By continuing with Google you confirm you are 16 or older and accept the <Link className="text-link hover:underline" href="/terms">Terms</Link> and <Link className="text-link hover:underline" href="/privacy">Privacy Policy</Link>.
      </p>
      {err && <p role="alert" className="mt-2 text-center text-sm text-danger">{err}</p>}
      <div className="mt-6 flex items-center gap-3 text-xs text-text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-border" /> or use your email <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
