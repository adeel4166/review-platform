import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { editSeller, sellerEditInput } from "@/server/admin/manage";
import { idParam } from "@/server/validation";
import { getSellerDetail } from "@/server/admin/detail";

export const runtime = "nodejs";

/** Admin: edit a business profile. Audited. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    const id = idParam.parse((await ctx.params).id);
    return json(await editSeller(db, actor, id, sellerEditInput.parse(await readJson(req))));
  });
}

/** Admin: one business with products, reviews, replies, team and penalties. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireAdmin();
    const detail = await getSellerDetail(db, idParam.parse((await ctx.params).id));
    if (!detail) throw new HttpError(404, "not_found", "Business not found");
    return json(detail);
  });
}
