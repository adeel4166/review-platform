import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { loadSellerAnalytics } from "@/server/seller-hub";
import { requireUser } from "@/server/session";
import { assertSellerSubscribed } from "@/server/billing/service";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Seller analytics for members of the business: totals on every plan, 30-day trend and per-product numbers on Pro. */
export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const sellerId = idParam.parse((await ctx.params).sellerId);
    const out = await loadSellerAnalytics(db, actor, sellerId);
    if (out) await assertSellerSubscribed(db, actor, sellerId);
    if (!out) throw new HttpError(404, "not_found", "Seller not found");
    return json(out, 200, { "Cache-Control": "private, no-store" });
  });
}
