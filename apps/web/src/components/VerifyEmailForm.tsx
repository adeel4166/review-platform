"use client";

import { useState } from "react";
import Link from "next/link";
import { useT } from "@/i18n/client";

export function VerifyEmailForm({ token }: { token: string }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "ok" | "bad">("idle");
  const [password, setPassword] = useState("");
  async function confirm() {
    setState("busy");
    try {
      const res = await fetch("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, newPassword: password }) });
      setState(res.ok ? "ok" : "bad");
    } catch {
      setState("bad");
    }
  }
  if (state === "ok") {
    return (
      <div role="status" className="mt-6 space-y-4">
        <p className="rounded-md bg-success-bg p-4 text-success">{t("verify.done")}</p>
        <Link className="inline-flex min-h-target w-full items-center justify-center rounded-md bg-primary px-4 py-2 font-semibold text-on-primary hover:bg-primary-hover" href="/login">{t("register.signIn")}</Link>
      </div>
    );
  }
  return (
    <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); if (token && password.length >= 10 && state !== "busy") void confirm(); }}>
      {state === "bad" && <p role="alert" className="rounded-md border border-danger bg-danger-bg p-3 text-danger">{t("verify.invalid")}</p>}
      <label className="block">
        <span className="font-medium">{t("verify.newPassword")}</span>
        <input type="password" name="newPassword" autoComplete="new-password" aria-describedby="verify-pw-help" minLength={10} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)}
          className="mt-1 block min-h-target w-full rounded-md border px-3 py-2" />
        <span id="verify-pw-help" className="mt-1 block text-sm">{t("verify.newPasswordHelp")}</span>
      </label>
      <button type="submit" disabled={!token || password.length < 10 || state === "busy"}
        className="inline-flex min-h-target w-full items-center justify-center rounded-md bg-primary px-4 py-2 font-semibold text-on-primary hover:bg-primary-hover">
        {t("verify.confirm")}
      </button>
    </form>
  );
}
