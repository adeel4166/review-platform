"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

/**
 * Smooth, CSRF-safe NextAuth sign-out button. Clears the session cookie via /api/auth/signout
 * and redirects cleanly to the signed-out home page without any intermediate confirmation screen.
 */
export function SignOutButton({ variant = "button" }: { variant?: "icon" | "button" | "row" }) {
  const [busy, setBusy] = useState(false);

  async function onSignOut() {
    if (busy) return;
    setBusy(true);
    try {
      const csrfRes = await fetch("/api/auth/csrf", { cache: "no-store" });
      const { csrfToken } = (await csrfRes.json().catch(() => ({}))) as { csrfToken?: string };
      if (csrfToken) {
        const body = new URLSearchParams({ csrfToken, callbackUrl: "/", json: "true" });
        await fetch("/api/auth/signout", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        });
      }
    } catch {
      // fall through to hard navigation
    } finally {
      window.location.href = "/";
    }
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={onSignOut}
        disabled={busy}
        title="Log out"
        aria-label="Log out"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-subtle hover:text-text disabled:opacity-50 motion-reduce:transition-none"
      >
        <LogOut aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>
    );
  }

  if (variant === "row") {
    return (
      <button
        type="button"
        onClick={onSignOut}
        disabled={busy}
        className="flex min-h-[3rem] w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm font-medium text-text transition-colors hover:bg-bg-subtle disabled:opacity-50 motion-reduce:transition-none"
      >
        <span className="flex items-center gap-3">
          <LogOut aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />
          <span>{busy ? "Logging out…" : "Log out"}</span>
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onSignOut}
      disabled={busy}
      className="inline-flex min-h-target items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 text-sm font-semibold text-text-muted transition-colors hover:bg-bg-subtle hover:text-text disabled:opacity-50 motion-reduce:transition-none"
    >
      <LogOut aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
      <span>{busy ? "Logging out…" : "Log out"}</span>
    </button>
  );
}
