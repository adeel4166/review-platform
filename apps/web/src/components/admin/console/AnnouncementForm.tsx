"use client";

import { useState } from "react";
import { Card } from "./ui";
import { ActionStatus, btnPrimary, field, useAdminAction } from "./actions";

const AUD = { all: "Everyone (all active users)", sellers: "Business members", staff: "Staff only (test first)" } as const;

export function AnnouncementForm() {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [f, setF] = useState({ title: "", body: "", url: "", audience: "staff" as keyof typeof AUD });
  async function send() {
    if (!window.confirm(`Send “${f.title}” to: ${AUD[f.audience]}? It cannot be unsent.`)) return;
    const r = await run<{ recipients: number }>("/api/admin/announcements", "POST", { title: f.title.trim(), body: f.body.trim(), url: f.url.trim() || null, audience: f.audience });
    if (r) { setOk(`Sent to ${r.recipients} user(s).`); setF({ ...f, title: "", body: "", url: "" }); }
  }
  return (
    <Card title="New announcement">
      {dialog}
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-xs font-semibold text-text-muted">Title<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} className={`${field} mt-1`} /></label>
        <label className="text-xs font-semibold text-text-muted">Audience
          <select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value as keyof typeof AUD })} className={`${field} mt-1`}>{Object.entries(AUD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="text-xs font-semibold text-text-muted md:col-span-2">Message<textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} maxLength={1000} rows={4} className={`${field} mt-1 h-auto py-2`} /></label>
        <label className="text-xs font-semibold text-text-muted md:col-span-2">Link (optional: in-app path like /pricing, or https://)<input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} maxLength={500} className={`${field} mt-1`} /></label>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" disabled={busy || f.title.trim().length < 3 || f.body.trim().length < 3} onClick={send} className={btnPrimary}>{busy ? "Sending…" : "Send"}</button>
        <ActionStatus error={error} ok={ok} />
      </div>
    </Card>
  );
}
