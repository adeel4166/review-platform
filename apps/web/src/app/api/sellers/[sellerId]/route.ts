import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { loadSellerHub } from "@/server/seller-hub";
import { requireUser } from "@/server/session";
import { assertSellerSubscribed } from "@/server/billing/service";
import { getImageResolver } from "@/server/storage";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Business hub for a member of the seller: profile, role, team, products, review inbox and KPIs. 404 for non-members. */
export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const sellerId = idParam.parse((await ctx.params).sellerId);
    const out = await loadSellerHub(db, actor, sellerId, getImageResolver());
    if (!out) throw new HttpError(404, "not_found", "Seller not found");
    await assertSellerSubscribed(db, actor, sellerId); // 402 subscription_required -> the app opens web billing
    return json(out, 200, { "Cache-Control": "private, no-store" });
  });
}
