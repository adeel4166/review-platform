import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { getSellerDashboard } from "@/server/seller-views";
import { loadSellerHubData } from "@/server/seller-hub";
import { attentionCounts, buildChecklist, loadChecklistFacts } from "@/server/seller-checklist";
import { getImageResolver } from "@/server/storage";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Seller Studio overview for the app: the "Set up your business" steps, what needs attention and the latest reviews. */
export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const sellerId = idParam.parse((await ctx.params).sellerId);
    const d = await getSellerDashboard(db, actor, sellerId);
    if (!d) throw new HttpError(404, "not_found", "Seller not found");
    const verified = d.seller.status === "VERIFIED" && !!d.seller.verifiedDomain;
    const hub = await loadSellerHubData(db, sellerId, getImageResolver());
    const facts = await loadChecklistFacts(db, sellerId, hub.products, verified);
    const { steps, done, total } = buildChecklist(facts);
    return json({
      canManage: d.canManage,
      checklist: { steps: steps.filter((s) => d.canManage || s.key !== "verify"), done, total },
      attention: attentionCounts(facts),
      latestReviews: hub.reviews.slice(0, 5).map((r) => ({ id: r.id, rating: r.rating, title: r.title ?? null, product: r.product })),
    }, 200, { "Cache-Control": "private, no-store" });
  });
}
