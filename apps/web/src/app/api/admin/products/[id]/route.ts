import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { deleteProduct, productDeleteInput, productPatch, updateProduct } from "@/server/admin/catalog";
import { requireAdmin, requireStepUp } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Fix a product's name/brand/category/buy link/price or take it down (ARCHIVED/REMOVED). Needs a reason; audited. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await updateProduct(db, actor, idParam.parse((await ctx.params).id), productPatch.parse(await readJson(req))));
  });
}

/** Permanently delete a product without reviews (fresh step-up needed). Products with history are set to REMOVED instead. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    return json(await deleteProduct(db, actor, idParam.parse((await ctx.params).id), productDeleteInput.parse(await readJson(req))));
  });
}
