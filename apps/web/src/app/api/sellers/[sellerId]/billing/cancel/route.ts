import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireUser } from "@/server/session";
import { paddleConfig } from "@/server/billing/paddle";
import { cancelSubscription } from "@/server/billing/service";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Business owner: cancel the subscription at the end of the paid period. */
export async function POST(req: Request, { params }: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const sellerId = idParam.parse((await params).sellerId);
    await readJson(req); // CSRF origin + JSON content-type check
    const cfg = paddleConfig();
    if (!cfg) throw new HttpError(503, "billing_unavailable", "Billing is not available right now.");
    return json(await cancelSubscription(db, actor, sellerId, cfg));
  });
}
