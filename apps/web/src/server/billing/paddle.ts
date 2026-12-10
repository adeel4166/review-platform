import { createHmac, timingSafeEqual } from "node:crypto";
import { systemClock } from "@rp/core";

/**
 * Paddle Billing (v2) adapter. Paddle is the Merchant of Record: it collects the money and handles sales tax/VAT worldwide.
 * - Checkout runs in the browser (Paddle.js overlay) with a public client-side token and a price id;
 * - our server keeps the secret API key (cancel a subscription) and the webhook secret;
 * - webhooks carry `Paddle-Signature: ts=<unix>;h1=<hex HMAC-SHA256 of "ts:rawBody">`.
 * Keys come from env only; never stored in the database. Only the client token and price ids are sent to the browser.
 */
export type PaddleEnv = "sandbox" | "production";
export type PlanType = "MONTHLY" | "YEARLY";

export interface PaddleConfig {
  env: PaddleEnv;
  apiKey: string;
  webhookSecret: string;
  clientToken: string;
  prices: Record<PlanType, string>;
}

/** Null unless every key and both price ids are set. `NEXT_PUBLIC_*` names are accepted as aliases (read at runtime here). */
export function paddleConfig(env: Record<string, string | undefined> = process.env): PaddleConfig | null {
  const get = (...names: string[]) => names.map((n) => env[n]?.trim()).find((v) => !!v) ?? "";
  const apiKey = get("PADDLE_API_KEY");
  const webhookSecret = get("PADDLE_WEBHOOK_SECRET");
  const clientToken = get("PADDLE_CLIENT_TOKEN", "NEXT_PUBLIC_PADDLE_CLIENT_TOKEN");
  const monthly = get("PADDLE_MONTHLY_PRICE_ID", "NEXT_PUBLIC_PADDLE_MONTHLY_PRICE_ID");
  const yearly = get("PADDLE_YEARLY_PRICE_ID", "NEXT_PUBLIC_PADDLE_YEARLY_PRICE_ID");
  if (!apiKey || !webhookSecret || !clientToken || !monthly.startsWith("pri_") || !yearly.startsWith("pri_")) return null;
  const mode = get("PADDLE_ENV", "NEXT_PUBLIC_PADDLE_ENV") === "production" ? "production" : "sandbox";
  return { env: mode, apiKey, webhookSecret, clientToken, prices: { MONTHLY: monthly, YEARLY: yearly } };
}

export const paddleApiBase = (cfg: Pick<PaddleConfig, "env">) => (cfg.env === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com");

export function planTypeForPrice(cfg: Pick<PaddleConfig, "prices">, priceId: string | null | undefined): PlanType | null {
  if (!priceId) return null;
  return priceId === cfg.prices.MONTHLY ? "MONTHLY" : priceId === cfg.prices.YEARLY ? "YEARLY" : null;
}

/** Checks `Paddle-Signature` over the exact raw body: any matching h1, timestamp within [toleranceSec]. */
export function verifyPaddleSignature(rawBody: string, header: string | null, secret: string, nowSec = Math.floor(systemClock.now().getTime() / 1000), toleranceSec = 300): boolean {
  if (!header) return false;
  let ts: number | null = null;
  const sigs: string[] = [];
  for (const part of header.split(";")) {
    const [k, v] = part.split("=", 2).map((s) => s?.trim());
    if (k === "ts" && v && /^\d+$/.test(v)) ts = Number(v);
    else if (k === "h1" && v && /^[0-9a-f]{64}$/i.test(v)) sigs.push(v.toLowerCase());
  }
  if (ts === null || sigs.length === 0 || Math.abs(nowSec - ts) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${ts}:${rawBody}`, "utf8").digest();
  return sigs.some((s) => {
    const got = Buffer.from(s, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

/** The parts of a Paddle event the billing service uses. */
export interface PaddleEvent {
  id: string;
  type: string;
  occurredAt: Date | null;
  /** Our checkout reference (custom_data.reference), set by our server before the overlay opens. */
  reference: string | null;
  subscriptionId: string | null;
  customerId: string | null;
  priceId: string | null;
  /** Subscription status: active | trialing | past_due | paused | canceled. */
  status: string | null;
  periodEnd: Date | null;
  /** When a scheduled cancellation takes effect (null when none). */
  cancelAt: Date | null;
  canceledAt: Date | null;
  billedAt: Date | null;
}

export function parsePaddleEvent(raw: unknown): PaddleEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as { event_id?: unknown; event_type?: unknown; occurred_at?: unknown; data?: unknown };
  if (typeof e.event_id !== "string" || !e.event_id || typeof e.event_type !== "string" || !e.event_type) return null;
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const str = (v: unknown, max = 128) => (typeof v === "string" && v ? v.slice(0, max) : null);
  const date = (v: unknown) => { const d = typeof v === "string" ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
  const d = obj(e.data);
  const isSub = e.event_type.startsWith("subscription.");
  const items = Array.isArray(d.items) ? d.items : [];
  const priceId = str(obj(obj(items[0]).price).id) ?? str(obj(items[0]).price_id);
  const scheduled = obj(d.scheduled_change);
  return {
    id: e.event_id.slice(0, 128),
    type: e.event_type.slice(0, 64),
    occurredAt: date(e.occurred_at),
    reference: str(obj(d.custom_data).reference, 64),
    subscriptionId: isSub ? str(d.id) : str(d.subscription_id),
    customerId: str(d.customer_id, 64),
    priceId,
    status: isSub ? str(d.status, 20) : null,
    periodEnd: date(obj(d.current_billing_period).ends_at) ?? date(obj(d.billing_period).ends_at),
    cancelAt: scheduled.action === "cancel" ? date(scheduled.effective_at) : null,
    canceledAt: date(d.canceled_at),
    billedAt: date(d.billed_at),
  };
}

/** Cancels at the end of the paid period (the seller keeps access until then). Returns when it takes effect. */
export async function cancelPaddleSubscription(cfg: PaddleConfig, subscriptionId: string, fetchImpl: typeof fetch = fetch): Promise<Date | null> {
  const res = await fetchImpl(`${paddleApiBase(cfg)}/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ effective_from: "next_billing_period" }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => null)) as { data?: { scheduled_change?: { effective_at?: unknown }; canceled_at?: unknown } } | null;
  if (!res.ok) throw new Error(`paddle_cancel_failed:${res.status}`);
  const at = body?.data?.scheduled_change?.effective_at ?? body?.data?.canceled_at;
  const d = typeof at === "string" ? new Date(at) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}
