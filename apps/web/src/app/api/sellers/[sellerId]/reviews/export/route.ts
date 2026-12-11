import { db } from "@/server/db";
import { assertSellerPro } from "@/server/billing/service";
import { handle } from "@/server/http";
import { sellerReviewsCsv } from "@/server/seller-inbox";
import { requireSellerMember } from "@/server/seller-requests";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Pro: CSV of the business's published reviews (last 365 days). Members only. */
export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const sellerId = idParam.parse((await ctx.params).sellerId);
    await requireSellerMember(db, actor, sellerId);
    await assertSellerPro(db, actor, sellerId);
    return new Response(await sellerReviewsCsv(db, sellerId), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="reviews.csv"', "Cache-Control": "no-store" } });
  });
}
