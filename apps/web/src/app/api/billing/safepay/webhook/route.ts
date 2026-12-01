import { db } from "@/server/db";
import { safepayConfig, parseSafepayEvent, verifySafepaySignature } from "@/server/billing/safepay";
import { handleSafepayEvent } from "@/server/billing/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Safepay webhook endpoint (configure it in the Safepay Dashboard -> Developers -> Endpoints, event version v2.0.0).
 * The signature is checked over the exact raw body before anything is parsed. Unsigned or forged calls get 401 and change nothing.
 * Valid events answer 200 quickly; duplicates are acknowledged (200) without being applied twice.
 */
export async function POST(req: Request) {
  const cfg = safepayConfig();
  if (!cfg) return Response.json({ error: { code: "billing_unavailable" } }, { status: 503 });
  const raw = await req.text();
  if (raw.length > 256_000 || !verifySafepaySignature(raw, req.headers.get("x-sfpy-signature"), cfg.webhookSecret)) {
    return Response.json({ error: { code: "invalid_signature" } }, { status: 401 });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return Response.json({ error: { code: "invalid_json" } }, { status: 400 }); }
  const ev = parseSafepayEvent(body);
  if (!ev) return Response.json({ error: { code: "invalid_event" } }, { status: 400 });
  try {
    const outcome = await handleSafepayEvent(db, ev, body as never, cfg);
    return Response.json({ received: true, outcome });
  } catch {
    // Not acknowledged, so Safepay retries; nothing was committed (single transaction).
    return Response.json({ error: { code: "processing_failed" } }, { status: 500 });
  }
}
