import { db } from "@/server/db";
import { handle, HttpError, json } from "@/server/http";
import { isCrossOrigin } from "@/server/origin";
import { requireAdmin } from "@/server/session";
import { limitTrendingRefresh } from "@/server/ratelimit";
import { refreshProductInsight } from "@/server/admin/product-insight";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** Admin: check an imported product's Amazon rating and buyer verdict again. Shares the scraping-credit budget. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    if (isCrossOrigin(req)) throw new HttpError(403, "cross_origin", "Cross-origin request rejected");
    await limitTrendingRefresh(actor.id);
    return json(await refreshProductInsight(db, actor, (await ctx.params).id));
  });
}
