"use client";

import { useState } from "react";
import type { SiteSettings } from "@/server/admin/settings";
import { Card } from "./ui";
import { ActionStatus, btnPrimary, field, useAdminAction } from "./actions";

function Toggle({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: string; help: string }) {
  return (
    <label className="flex items-start gap-3 py-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4" />
      <span><span className="block text-sm font-semibold text-text">{label}</span><span className="block text-xs text-text-muted">{help}</span></span>
    </label>
  );
}

export function SettingsForm({ initial }: { initial: SiteSettings }) {
  const { run, busy, error, ok, setOk, dialog } = useAdminAction();
  const [s, setS] = useState(initial);
  const [bannerOn, setBannerOn] = useState(!!initial.banner);
  const [banner, setBanner] = useState(initial.banner ?? { text: "", tone: "info" as const });
  async function save() {
    const body = { registrationOpen: s.registrationOpen, postsNeedApproval: s.postsNeedApproval, banner: bannerOn ? { text: banner.text.trim(), tone: banner.tone } : null };
    if (await run("/api/admin/settings", "PUT", body)) setOk("Settings saved.");
  }
  return (
    <div className="space-y-4">
      {dialog}
      <Card title="Site banner">
        <Toggle checked={bannerOn} onChange={setBannerOn} label="Show a banner on every page" help="For maintenance windows, outages or important news." />
        {bannerOn && (
          <div className="grid gap-2 md:grid-cols-[1fr_10rem]">
            <input value={banner.text} onChange={(e) => setBanner({ ...banner, text: e.target.value })} maxLength={300} placeholder="e.g. Scheduled maintenance tonight 01:00–02:00 UTC." className={field} aria-label="Banner text" />
            <select value={banner.tone} onChange={(e) => setBanner({ ...banner, tone: e.target.value as "info" | "warning" })} className={field} aria-label="Banner style"><option value="info">Info</option><option value="warning">Warning</option></select>
          </div>
        )}
      </Card>
      <Card title="Accounts and content">
        <Toggle checked={s.registrationOpen} onChange={(v) => setS({ ...s, registrationOpen: v })} label="Allow new sign-ups" help="Off: new accounts (email or Google) are refused; existing users still sign in. Use during spam waves." />
        <Toggle checked={s.postsNeedApproval} onChange={(v) => setS({ ...s, postsNeedApproval: v })} label="Hold every new post and reel for approval" help="Off (default): posts go live at once except from low-trust authors. On: all wait in Posts & reels." />
      </Card>
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy || (bannerOn && banner.text.trim().length < 3)} onClick={save} className={btnPrimary}>Save settings</button>
        <ActionStatus error={error} ok={ok} />
      </div>
    </div>
  );
}
