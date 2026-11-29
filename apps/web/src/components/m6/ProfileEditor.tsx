"use client";

import { useState } from "react";
import { t } from "@/i18n/en";
import { ApiError, api } from "@/lib/upload";

export const BIO_MAX = 300;
export function profileErrorKey(e: unknown) {
  const c = e instanceof ApiError ? e.code : "";
  return c === "handle_taken" ? "profile.err.taken" as const : c === "handle_change_limit" ? "profile.err.limit" as const : "profile.err.generic" as const;
}

const inputCls = "mt-1.5 block w-full rounded-lg border border-border bg-bg-subtle px-3.5 py-2.5 text-sm text-text transition-colors focus:border-border-strong focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-focus motion-reduce:transition-none";

export function ProfileEditor({ initial }: { initial: { handle: string; displayName: string; bio: string | null } }) {
  const [v, setV] = useState({ handle: initial.handle, displayName: initial.displayName, bio: initial.bio ?? "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/me/profile", { method: "PATCH", body: JSON.stringify({ displayName: v.displayName, bio: v.bio.trim() === "" ? null : v.bio, ...(v.handle !== initial.handle ? { handle: v.handle } : {}) }) });
      setMsg({ ok: true, text: t("profile.saved") });
    } catch (e2) {
      setMsg({ ok: false, text: t(profileErrorKey(e2)) });
    }
  }
  return (
    <form onSubmit={save} className="mt-4 space-y-4" noValidate>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`rounded-lg border px-3.5 py-2.5 text-sm ${msg.ok ? "border-success/30 bg-success-bg text-success" : "border-danger/30 bg-danger-bg text-danger"}`}>
          {msg.text}
        </p>
      )}
      <div>
        <label htmlFor="pe-name" className="block text-sm font-medium text-text">{t("profile.displayName")}</label>
        <input id="pe-name" maxLength={64} value={v.displayName} onChange={(e) => setV({ ...v, displayName: e.target.value })} className={inputCls} autoComplete="nickname" />
      </div>
      <div>
        <label htmlFor="pe-handle" className="block text-sm font-medium text-text">{t("profile.handle")}</label>
        <p id="pe-handle-h" className="mt-0.5 text-xs text-text-muted">{t("profile.handle.hint")}</p>
        <input id="pe-handle" aria-describedby="pe-handle-h" value={v.handle} onChange={(e) => setV({ ...v, handle: e.target.value })} className={inputCls} autoComplete="username" />
      </div>
      <div>
        <label htmlFor="pe-bio" className="block text-sm font-medium text-text">{t("profile.bio")}</label>
        <textarea id="pe-bio" rows={4} maxLength={BIO_MAX} value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} className={inputCls} />
        <p className="mt-1 text-right text-xs tabular-nums text-text-muted">{v.bio.length}/{BIO_MAX}</p>
      </div>
      <button type="submit" className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover">
        {t("profile.save")}
      </button>
    </form>
  );
}
