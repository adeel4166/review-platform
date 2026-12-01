import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Safepay adapter (Pakistan). Contract from Safepay's subscriptions guide (safepay-docs.netlify.app/developers/subscriptions):
 * - server calls authenticate with header `X-SFPY-MERCHANT-SECRET: <secret key>` (sandbox and live keys differ);
 * - a short-lived checkout token comes from `POST {api}/client/passport/v1/token` -> `{ data: "<token>" }`;
 * - the customer subscribes on the hosted page `{checkout}/checkout/auth/login?plan_id&auth_token&env&redirect_url&cancel_url`;
 * - webhooks carry `X-SFPY-SIGNATURE` = lowercase hex HMAC-SHA512 of the raw body with the endpoint's webhook secret.
 * The Pro plan itself is created once in the Safepay Dashboard; its token goes in SAFEPAY_PRO_PLAN_ID.
 */
export interface SafepayConfig {
  env: "sandbox" | "production";
  apiHost: string;
  checkoutHost: string;
  secretKey: string;
  webhookSecret: string;
  planId: string;
  /** Days of Pro granted per successful charge (plan interval); a 3-day grace is added on top. */
  periodDays: number;
}

/** Null unless every value is configured (env only; keys are never stored in the database or sent to the browser). */
export function safepayConfig(env: Record<string, string | undefined> = process.env): SafepayConfig | null {
  const mode = env.SAFEPAY_ENV?.trim() === "production" ? "production" : "sandbox";
  const secretKey = env.SAFEPAY_SECRET_KEY?.trim();
  const webhookSecret = env.SAFEPAY_WEBHOOK_SECRET?.trim();
  const planId = env.SAFEPAY_PRO_PLAN_ID?.trim();
  if (!secretKey || !webhookSecret || !planId) return null;
  const periodDays = Math.min(400, Math.max(1, Number.parseInt(env.SAFEPAY_PRO_PERIOD_DAYS ?? "31", 10) || 31));
  return {
    env: mode,
    apiHost: mode === "production" ? "https://api.getsafepay.com" : "https://sandbox.api.getsafepay.com",
    checkoutHost: mode === "production" ? "https://getsafepay.com" : "https://sandbox.api.getsafepay.com",
    secretKey, webhookSecret, planId, periodDays,
  };
}

/** Short-lived (about 1 h) token that authorises one hosted checkout. */
export async function createCheckoutToken(cfg: SafepayConfig, fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(`${cfg.apiHost}/client/passport/v1/token`, {
    method: "POST",
    headers: { "X-SFPY-MERCHANT-SECRET": cfg.secretKey, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => null)) as { data?: unknown } | null;
  if (!res.ok || typeof body?.data !== "string" || !body.data) throw new Error(`safepay_token_failed:${res.status}`);
  return body.data;
}

/**
 * Hosted subscription checkout URL. `reference` is ours: it is added to the URL and also stored before redirecting, so a webhook
 * can be matched by reference when Safepay echoes it, or later by subscription id.
 */
export function checkoutUrl(cfg: SafepayConfig, o: { token: string; redirectUrl: string; cancelUrl: string; reference: string }): string {
  const q = new URLSearchParams({ plan_id: cfg.planId, auth_token: o.token, env: cfg.env, redirect_url: o.redirectUrl, cancel_url: o.cancelUrl, reference: o.reference });
  return `${cfg.checkoutHost}/checkout/auth/login?${q.toString()}`;
}

/** Constant-time check of `X-SFPY-SIGNATURE` (hex HMAC-SHA512 of the exact raw body). */
export function verifySafepaySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !/^[0-9a-f]+$/i.test(signature.trim())) return false;
  const expected = Buffer.from(createHmac("sha512", secret).update(rawBody, "utf8").digest("hex"), "hex");
  const got = Buffer.from(signature.trim().toLowerCase(), "hex");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** The fields we rely on from a Safepay subscription webhook (anything else is kept only in the stored payload). */
export interface SafepayEvent { id: string; type: string; reference: string | null; subscriptionId: string | null; planId: string | null }

export function parseSafepayEvent(raw: unknown): SafepayEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as { id?: unknown; type?: unknown; data?: Record<string, unknown> };
  if (typeof e.id !== "string" || !e.id || typeof e.type !== "string" || !e.type) return null;
  const d = e.data ?? {};
  const str = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 128) : null);
  return { id: e.id.slice(0, 128), type: e.type.slice(0, 64), reference: str(d.reference), subscriptionId: str(d.subscription_id) ?? str(d.sub_id), planId: str(d.plan_id) };
}
