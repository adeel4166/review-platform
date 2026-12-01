"use client";

import { useState } from "react";
import { CheckCircle2, LogOut, Mail, ShieldCheck } from "lucide-react";

/**
 * ApexFans-style Security Cards:
 * 1. Security email alerts: read-only status. Alerts about 2FA and recovery changes are always sent (SEC-M3B-01), so there is
 *    nothing to switch; the old on/off switch only changed the screen and was removed (Sprint 1).
 * 2. Active Sessions ("Sign out all other devices" via /api/account/sessions/revoke-others)
 */
export function SecurityPreferencesCard({
  email,
  emailVerified,
}: {
  email: string;
  emailVerified: boolean;
}) {
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);
  const [busySessions, setBusySessions] = useState(false);

  async function revokeOthers() {
    if (busySessions) return;
    setBusySessions(true);
    setSessionMsg(null);
    try {
      const res = await fetch("/api/account/sessions/revoke-others", { method: "POST" });
      if (res.ok) setSessionMsg("Signed out of all other devices.");
      else setSessionMsg("Could not sign out other devices right now.");
    } catch {
      setSessionMsg("Network error. Please try again.");
    } finally {
      setBusySessions(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Email Verification / Email 2FA Card */}
      <section className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-link">
              <Mail aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-text">Security email alerts</h2>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${emailVerified ? "bg-success-bg text-success" : "bg-bg-subtle text-text-muted"}`}>
                  {emailVerified ? "Always on" : "Email not verified"}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">
                We email <strong className="text-text">{email}</strong> whenever two-factor sign-in or your recovery codes change, so you notice if it was not you. For stronger sign-in protection, use an authenticator app (two-factor sign-in on this page).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Active Sessions Card */}
      <section className="rounded-lg bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bg-subtle text-text">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div>
              <h2 className="text-base font-bold text-text">Active sessions</h2>
              <p className="mt-1 text-xs text-text-muted">
                If you notice unfamiliar activity, sign out of every other browser and phone immediately.
              </p>
              {sessionMsg && (
                <p role="status" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                  <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{sessionMsg}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={revokeOthers}
            disabled={busySessions}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-subtle px-3.5 text-xs font-semibold text-text transition-colors hover:bg-surface disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{busySessions ? "Signing out…" : "Sign out other devices"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
