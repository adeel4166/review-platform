"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { initializePaddle, type Paddle, type PaddleEventData } from "@paddle/paddle-js";
import { useT } from "@/i18n/client";

type PlanType = "MONTHLY" | "YEARLY";
interface CheckoutInfo { environment: "sandbox" | "production"; clientToken: string; priceId: string; planType: PlanType; reference: string; sellerId: string; email: string | null }

/**
 * Owner-only plan buttons. Our server first saves a checkout row and returns the Paddle client token, price id and our reference
 * (POST /api/sellers/:id/billing/checkout); Paddle.js then opens the overlay. After `checkout.completed` we wait for the webhook to
 * switch access on (GET /api/sellers/:id/billing), then open the Seller Hub.
 */
export function PaddlePlanButtons({ sellerId, enabled }: { sellerId: string; enabled: boolean }) {
  const t = useT();
  const router = useRouter();
  const paddle = useRef<Paddle | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "confirming" | "active" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (state !== "confirming") return;
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      const res = await fetch(`/api/sellers/${encodeURIComponent(sellerId)}/billing`, { cache: "no-store" }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { active?: boolean } | null;
      if (body?.active) {
        clearInterval(timer);
        setState("active");
        router.push(`/seller/${encodeURIComponent(sellerId)}`);
        router.refresh();
      } else if (tries >= 40) {
        clearInterval(timer); // ~2 minutes; the page still updates on the next visit once the webhook lands
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [state, sellerId, router]);

  async function subscribe(planType: PlanType) {
    setState("busy");
    setError("");
    const res = await fetch(`/api/sellers/${encodeURIComponent(sellerId)}/billing/checkout`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planType }),
    }).catch(() => null);
    const info = (await res?.json().catch(() => null)) as (CheckoutInfo & { error?: { message?: string } }) | null;
    if (!res?.ok || !info?.priceId) {
      setError(info?.error?.message ?? t("billing.err.checkout"));
      setState("error");
      return;
    }
    try {
      paddle.current ??= (await initializePaddle({
        environment: info.environment,
        token: info.clientToken,
        eventCallback: (e: PaddleEventData) => {
          if (e.name === "checkout.completed") setState("confirming");
          if (e.name === "checkout.closed") setState((s) => (s === "busy" ? "idle" : s));
        },
      })) ?? null;
      if (!paddle.current) throw new Error("paddle_init_failed");
      paddle.current.Checkout.open({
        items: [{ priceId: info.priceId, quantity: 1 }],
        ...(info.email ? { customer: { email: info.email } } : {}),
        customData: { sellerId: info.sellerId, planType: info.planType, reference: info.reference },
      });
    } catch {
      setError(t("billing.err.checkout"));
      setState("error");
    }
  }

  if (state === "confirming" || state === "active") {
    return <p role="status" className="rounded-lg bg-success-bg px-4 py-3 text-sm text-success">{t(state === "active" ? "billing.activated" : "billing.confirming")}</p>;
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        {(["MONTHLY", "YEARLY"] as const).map((p) => (
          <section key={p} className={`rounded-xl border border-border bg-surface p-5 ${p === "YEARLY" ? "ring-2 ring-primary" : ""}`}>
            <h3 className="text-base font-bold text-text">{t(p === "MONTHLY" ? "billing.monthly" : "billing.yearly")}</h3>
            <p className="mt-1 text-2xl font-bold text-text">{t(p === "MONTHLY" ? "billing.monthly.price" : "billing.yearly.price")}</p>
            {p === "YEARLY" && <p className="text-xs font-semibold text-success">{t("billing.yearly.save")}</p>}
            <button type="button" disabled={!enabled || state === "busy"} onClick={() => void subscribe(p)} className="apx-btn apx-btn-pill mt-4 min-h-10 w-full px-5 text-sm disabled:opacity-60">
              {t("billing.choose")}
            </button>
          </section>
        ))}
      </div>
      <p className="text-xs text-text-muted">{t(enabled ? "billing.note" : "billing.unavailable")}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Owner: cancel at the end of the paid period (POST /api/sellers/:id/billing/cancel). */
export function CancelSubscriptionButton({ sellerId }: { sellerId: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function cancel() {
    if (!window.confirm(t("billing.cancelConfirm"))) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/sellers/${encodeURIComponent(sellerId)}/billing/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
    else setError(t("billing.err.cancel"));
  }
  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} onClick={() => void cancel()} className="apx-btn-soft min-h-10 px-5 text-sm disabled:opacity-60">{t("billing.cancel")}</button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
