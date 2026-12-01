"use client";

import { useState } from "react";
import Link from "next/link";
import { useT } from "@/i18n/client";

const input = "mt-1 block min-h-target w-full rounded-md border border-transparent bg-bg px-3.5 py-2 text-text focus:outline-hidden focus:ring-2 focus:ring-primary";
const button = "inline-flex min-h-target w-full items-center justify-center rounded-md bg-primary px-4 py-2 font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60";

/** Step 1: ask for the email. The answer is identical whether or not an account exists. */
export function ForgotPasswordForm() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  async function submit() {
    setState("busy");
    try {
      const res = await fetch("/api/auth/password-reset/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      setState(res.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  }
  if (state === "sent") return <p role="status" className="mt-6 rounded-md bg-info-bg p-4 text-info">{t("reset.sent")}</p>;
  return (
    <form className="mt-6 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); if (email.includes("@") && state !== "busy") void submit(); }}>
      {state === "error" && <p role="alert" className="rounded-md bg-danger-bg p-3 text-danger">{t("reset.error")}</p>}
      <label className="block">
        <span className="font-medium">{t("auth.email")}</span>
        <input type="email" name="email" autoComplete="username" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={input} />
      </label>
      <button type="submit" disabled={!email.includes("@") || state === "busy"} className={button}>{t("reset.send")}</button>
      <p className="text-center text-sm"><Link href="/login" className="font-semibold text-link hover:underline">{t("reset.backToSignIn")}</Link></p>
    </form>
  );
}

/** Step 2: choose the new password from the mailed link. GET never consumes the token; only this POST does. */
export function ResetPasswordForm({ token }: { token: string }) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad">("idle");
  async function submit() {
    setState("busy");
    try {
      const res = await fetch("/api/auth/password-reset/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, newPassword: password }) });
      setState(res.ok ? "ok" : "bad");
    } catch {
      setState("bad");
    }
  }
  if (state === "ok") {
    return (
      <div role="status" className="mt-6 space-y-4">
        <p className="rounded-md bg-success-bg p-4 text-success">{t("reset.done")}</p>
        <Link href="/login" className={button}>{t("register.signIn")}</Link>
      </div>
    );
  }
  const invalidNote = (
    <p role="alert" className="rounded-md bg-danger-bg p-3 text-danger">
      {t("reset.invalid")} <Link href="/forgot-password" className="font-semibold underline">{t("reset.requestNew")}</Link>
    </p>
  );
  return (
    <form className="mt-6 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); if (token && password.length >= 10 && state !== "busy") void submit(); }}>
      {(!token || state === "bad") && invalidNote}
      <label className="block">
        <span className="font-medium">{t("reset.newPassword")}</span>
        <input type="password" name="newPassword" autoComplete="new-password" aria-describedby="reset-pw-help" minLength={10} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
        <span id="reset-pw-help" className="mt-1 block text-sm text-text-muted">{t("reset.newPasswordHelp")}</span>
      </label>
      <button type="submit" disabled={!token || password.length < 10 || state === "busy"} className={button}>{t("reset.save")}</button>
    </form>
  );
}
