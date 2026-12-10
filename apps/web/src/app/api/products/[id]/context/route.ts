import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { loadProductContext } from "@/server/product-context";
import { limitPublicRead } from "@/server/ratelimit";
import { idParam } from "@/server/validation";
import { optionalUserId } from "@/server/viewer";

export const runtime = "nodejs";

/** Seller, buy link, price and the viewer's review state for a product (mobile product screen). The product itself is `GET /api/products/[id]`. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await limitPublicRead(req);
    const out = await loadProductContext(db, idParam.parse((await ctx.params).id), await optionalUserId());
    if (!out) throw new HttpError(404, "not_found", "Product not found");
    return json(out, 200, { "Cache-Control": "private, no-store" });
  });
}
