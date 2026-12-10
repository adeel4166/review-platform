import { db } from "@/server/db";
import { parsePaddleEvent, paddleConfig, verifyPaddleSignature } from "@/server/billing/paddle";
import { handlePaddleEvent } from "@/server/billing/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Paddle webhook (Paddle -> Developer tools -> Notifications; events: subscription.created, .activated, .updated, .trialing,
 * .past_due, .paused, .resumed, .canceled, transaction.completed). The signature is checked over the exact raw body before
 * anything is parsed. Unsigned or forged calls get 401 and change nothing; duplicates are acknowledged without being applied twice.
 */
export async function POST(req: Request) {
  const cfg = paddleConfig();
  if (!cfg) return Response.json({ error: { code: "billing_unavailable" } }, { status: 503 });
  const raw = await req.text();
  if (raw.length > 512_000 || !verifyPaddleSignature(raw, req.headers.get("paddle-signature"), cfg.webhookSecret)) {
    return Response.json({ error: { code: "invalid_signature" } }, { status: 401 });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return Response.json({ error: { code: "invalid_json" } }, { status: 400 }); }
  const ev = parsePaddleEvent(body);
  if (!ev) return Response.json({ error: { code: "invalid_event" } }, { status: 400 });
  try {
    return Response.json({ received: true, outcome: await handlePaddleEvent(db, ev, body as never, cfg) });
  } catch {
    // Not acknowledged, so Paddle retries; nothing was committed (single transaction).
    return Response.json({ error: { code: "processing_failed" } }, { status: 500 });
  }
}
