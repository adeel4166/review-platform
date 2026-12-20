import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { editSeller, sellerEditInput } from "@/server/admin/manage";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Admin: edit a business profile. Audited. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    const id = idParam.parse((await ctx.params).id);
    return json(await editSeller(db, actor, id, sellerEditInput.parse(await readJson(req))));
  });
}
