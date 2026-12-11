import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { categoryPatch, updateCategory } from "@/server/admin/catalog";
import { requireAdmin } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Rename, re-slug, move under another parent or reorder. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await updateCategory(db, actor, idParam.parse((await ctx.params).id), categoryPatch.parse(await readJson(req))));
  });
}
