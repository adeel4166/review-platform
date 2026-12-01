"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";

/**
 * Owner-only upgrade. With Safepay configured: "Subscribe with Safepay" opens the hosted checkout (POST /api/sellers/:id/billing/checkout).
 * "Request Pro" (POST /api/sellers/:id/plan-request) stays as the manual route, e.g. for bank transfer or invoicing.
 */
export function PlanUpgradeButton({ sellerId, requested, checkoutEnabled = false }: { sellerId: string; requested: boolean; checkoutEnabled?: boolean }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "requested" | "error">(requested ? "requested" : "idle");
  const [error, setError] = useState("");

  async function subscribe() {
    setState("busy");
    setError("");
    const res = await fetch(`/api/sellers/${encodeURIComponent(sellerId)}/billing/checkout`, { method: "POST", headers: { "Content-Type": "application/json" } }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { url?: string; error?: { message?: string } } | null;
    if (res?.ok && body?.url) { window.location.assign(body.url); return; }
    setError(body?.error?.message ?? t("plan.err.checkout"));
    setState("error");
  }
  async function request() {
    setState("busy");
    setError("");
    const res = await fetch(`/api/sellers/${encodeURIComponent(sellerId)}/plan-request`, { method: "POST", headers: { "Content-Type": "application/json" } }).catch(() => null);
    if (res?.ok) { setState("requested"); return; }
    setError(t("plan.err.request"));
    setState("error");
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {checkoutEnabled && <button type="button" disabled={state === "busy"} onClick={subscribe} className="apx-btn apx-btn-pill min-h-10 px-5 text-sm disabled:opacity-60">{t("plan.subscribe")}</button>}
        {state === "requested"
          ? <p role="status" className="text-sm font-medium text-success">{t("plan.requested")}</p>
          : <button type="button" disabled={state === "busy"} onClick={request} className={checkoutEnabled ? "apx-btn-soft min-h-10 px-5 text-sm disabled:opacity-60" : "apx-btn apx-btn-pill min-h-10 px-5 text-sm disabled:opacity-60"}>{checkoutEnabled ? t("plan.payOther") : t("plan.request")}</button>}
      </div>
      {checkoutEnabled && <p className="text-xs text-text-muted">{t("plan.cardNote")}</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
