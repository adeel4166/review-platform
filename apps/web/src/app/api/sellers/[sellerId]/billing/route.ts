import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { requireUser } from "@/server/session";
import { loadBillingStatus } from "@/server/billing/service";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Billing state of a business for its members: access, plan type, period end, scheduled cancellation. */
export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const out = await loadBillingStatus(db, actor, idParam.parse((await ctx.params).sellerId));
    if (!out) throw new HttpError(404, "not_found", "Seller not found");
    return json(out, 200, { "Cache-Control": "private, no-store" });
  });
}
