"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Clock3, KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import { useT } from "@/i18n/client";
import { ApiError, api } from "@/lib/upload";

const WINDOW_SECONDS = 10 * 60; // the pending session lives 10 minutes (ADR-0002)
const CODE_LENGTH = 6;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Second step of sign-in (wireframe 1.3). The 6-digit code is ONE real input (so autofill `one-time-code`, paste and screen
 * readers work as usual) drawn as six boxes on top. No auto-submit: the user presses Verify. The countdown is announced
 * only at 2:00 and 0:30 (role=timer is not a live region by default; the separate status text carries the two announcements).
 */
export function TwoFactorChallenge({ callbackUrl }: { callbackUrl: string }) {
  const t = useT();
  const [mode, setMode] = useState<"totp" | "recovery">("totp");
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(WINDOW_SECONDS);
  const [announce, setAnnounce] = useState("");
  const [ended, setEnded] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, [mode]);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      const s = Math.max(0, WINDOW_SECONDS - Math.floor((Date.now() - started) / 1000));
      setLeft(s);
      if (s === 120 || s === 30) setAnnounce(t("tf.challenge.timer", { time: fmt(s) }));
      if (s === 0) { setEnded(true); setAnnounce(t("tf.challenge.expired")); clearInterval(id); }
    }, 1000);
    return () => clearInterval(id);
  }, [t]);

  const recovery = mode === "recovery";
  const ready = recovery ? code.trim().length > 0 : code.length === CODE_LENGTH;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true); setError("");
    try {
      await api(recovery ? "/api/auth/2fa/recovery" : "/api/auth/2fa/verify", { method: "POST", body: JSON.stringify({ code: code.trim() }) });
      window.location.assign(callbackUrl); // full load so the upgraded session cookie is used
      return;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { setEnded(true); setError(t("tf.challenge.expired")); }
      else if (err instanceof ApiError && err.status === 429) setError(t("tf.challenge.err.throttled"));
      else if (err instanceof ApiError && (err.status === 400 || err.status === 403)) {
        setError(t(recovery ? "tf.challenge.err.recovery" : "tf.challenge.err.code"));
        if (!recovery) setCode(""); // a wrong TOTP is retyped from scratch
      } else setError(t("tf.challenge.err.generic"));
    }
    setBusy(false);
    input.current?.focus();
  }

  async function cancel() {
    try {
      const { csrfToken } = (await (await fetch("/api/auth/csrf")).json()) as { csrfToken: string };
      await fetch("/api/auth/signout", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken, json: "true" }) });
    } catch { /* the login page works either way */ }
    window.location.assign("/login");
  }

  function switchMode() {
    setMode(recovery ? "totp" : "recovery");
    setCode(""); setError("");
  }

  const urgent = left <= 120;
  const pct = Math.round((left / WINDOW_SECONDS) * 100);
  const Icon = recovery ? KeyRound : ShieldCheck;

  return (
    <div>
      <span aria-hidden="true" className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-subtle text-on-primary-subtle">
        <Icon className="h-7 w-7" strokeWidth={1.75} />
      </span>
      <h1 className="mt-5 text-[2rem] font-bold leading-tight text-text">{t("tf.challenge.title")}</h1>
      <p className="mt-2 text-[0.95rem] leading-relaxed text-text-muted">{recovery ? t("tf.challenge.recoveryLead") : t("tf.challenge.lead")}</p>

      <div role="alert" className={error ? "mt-5 flex items-start gap-2.5 rounded-lg bg-danger-bg px-3.5 py-3 text-sm text-danger" : "sr-only"}>
        {error && <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />}
        <span>{error}</span>
      </div>

      {ended ? (
        <button type="button" onClick={cancel} className="apx-btn apx-btn-pill mt-6 flex min-h-12 w-full items-center justify-center text-[0.95rem]">
          {t("tf.challenge.cancel")}
        </button>
      ) : (
        <form onSubmit={submit} noValidate aria-busy={busy} className="mt-6">
          {recovery ? (
            <div>
              <label htmlFor="tf-code" className="text-sm font-semibold text-text">{t("tf.challenge.recoveryCode")}</label>
              <input ref={input} id="tf-code" name="code" value={code} onChange={(e) => setCode(e.target.value.slice(0, 32))}
                autoComplete="off" inputMode="text" autoCapitalize="none" spellCheck={false} aria-describedby="tf-hint"
                className="mt-2 block min-h-14 w-full rounded-xl border-2 border-border bg-bg px-4 text-center font-mono text-lg tracking-[0.25em] text-text transition-colors focus:border-primary focus:outline-hidden" />
              <p id="tf-hint" className="mt-2 text-xs text-text-muted">{t("tf.challenge.recoveryHint")}</p>
            </div>
          ) : (
            <div>
              <label htmlFor="tf-code" className="sr-only">{t("tf.code")}</label>
              <div className="relative">
                {/* Six boxes are only a picture of the one real input stretched over them. */}
                <div aria-hidden="true" className="grid grid-cols-6 gap-2 sm:gap-3">
                  {Array.from({ length: CODE_LENGTH }, (_, i) => {
                    const active = focused && (i === code.length || (i === CODE_LENGTH - 1 && code.length === CODE_LENGTH));
                    return (
                      <span key={i} className={`flex aspect-[5/6] items-center justify-center rounded-xl border-2 bg-bg text-2xl font-bold tabular-nums text-text transition-colors sm:text-[1.7rem] ${
                        error ? "border-danger" : active ? "border-primary ring-4 ring-primary/15" : code[i] ? "border-primary/40" : "border-border"}`}>
                        {code[i] ?? (active ? <span className="h-7 w-0.5 animate-pulse bg-primary motion-reduce:animate-none" /> : "")}
                      </span>
                    );
                  })}
                </div>
                <input ref={input} id="tf-code" name="code" value={code} maxLength={CODE_LENGTH}
                  onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH)); if (error) setError(""); }}
                  onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                  autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" spellCheck={false}
                  className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0" />
              </div>
            </div>
          )}

          <button type="submit" disabled={busy || !ready} aria-disabled={busy || !ready}
            className="apx-btn apx-btn-pill mt-6 flex min-h-12 w-full items-center justify-center text-[0.95rem] disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? t("tf.challenge.verifying") : t("tf.challenge.verify")}
          </button>
        </form>
      )}

      {!ended && (
        <div className="mt-5">
          <div className={`flex items-center justify-between text-xs font-medium ${urgent ? "text-warning" : "text-text-muted"}`}>
            <span role="timer" aria-label={t("tf.challenge.timer", { time: fmt(left) })} className="inline-flex items-center gap-1.5">
              <Clock3 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />{t("tf.challenge.timer", { time: fmt(left) })}
            </span>
          </div>
          <div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded-full bg-bg-subtle">
            <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${urgent ? "bg-warning" : "bg-primary"}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
      <p role="status" className="sr-only">{announce}</p>

      <div className="mt-8 space-y-3 border-t border-border pt-6 text-sm">
        {!ended && (
          <div className="flex items-center gap-3 rounded-xl bg-bg px-4 py-3">
            {recovery ? <Smartphone aria-hidden="true" className="h-5 w-5 shrink-0 text-text-muted" strokeWidth={1.75} />
              : <KeyRound aria-hidden="true" className="h-5 w-5 shrink-0 text-text-muted" strokeWidth={1.75} />}
            <div className="min-w-0">
              {!recovery && <p className="text-text-muted">{t("tf.challenge.trouble")}</p>}
              <button type="button" onClick={switchMode} className="font-semibold text-link hover:underline">
                {recovery ? t("tf.challenge.useApp") : t("tf.challenge.useRecovery")}
              </button>
            </div>
          </div>
        )}
        {!ended && (
          <p className="text-center">
            <button type="button" onClick={cancel} className="min-h-target font-medium text-text-muted hover:text-text hover:underline">{t("tf.challenge.cancel")}</button>
          </p>
        )}
      </div>
    </div>
  );
}
