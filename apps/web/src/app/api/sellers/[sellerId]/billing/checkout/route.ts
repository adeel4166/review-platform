import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { requireUser } from "@/server/session";
import { safepayConfig } from "@/server/billing/safepay";
import { startCheckout } from "@/server/billing/service";
import { siteUrl } from "@/server/seo";

export const runtime = "nodejs";

/** Business owner: start a Pro subscription. Returns the hosted Safepay checkout URL to redirect to. */
export async function POST(_req: Request, { params }: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const cfg = safepayConfig();
    const origin = siteUrl();
    if (!cfg || !origin) throw new HttpError(503, "billing_unavailable", "Online payment is not available yet. Use “Request Pro” and our team will help.");
    return json(await startCheckout(db, actor, (await params).sellerId, cfg, origin));
  });
}
