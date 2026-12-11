import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { productPatch, updateProduct } from "@/server/admin/catalog";
import { requireAdmin } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Fix a product's name/brand/category or take it down (ARCHIVED/REMOVED). Needs a reason; audited. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await updateProduct(db, actor, idParam.parse((await ctx.params).id), productPatch.parse(await readJson(req))));
  });
}
