import { systemClock } from "@rp/core";
import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { createInviteToken } from "@/server/review-invites";
import { authorizeSellerProducts } from "@/server/seller-products";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/**
 * Seller owner/manager: a new one-time review invitation link for one of the business's live products. Each link labels at most
 * one review "Invited by the business" and expires after 60 days. Send one link per customer, to every customer (no gating).
 */
export async function POST(req: Request, ctx: { params: Promise<{ sellerId: string; productId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId, productId } = await ctx.params;
    await authorizeSellerProducts(db, actor, idParam.parse(sellerId));
    const product = await db.product.findFirst({ where: { id: idParam.parse(productId), sellerId, status: "ACTIVE" }, select: { id: true, slug: true } });
    if (!product) throw new HttpError(404, "not_found", "Only live products of this business can get invitation links");
    const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/+$/, "");
    const token = createInviteToken(product.id, systemClock.now());
    return json({ url: `${base}/products/${product.slug}/review?invite=${encodeURIComponent(token)}` }, 201);
  });
}
