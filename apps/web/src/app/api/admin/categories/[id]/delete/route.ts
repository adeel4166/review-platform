import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { categoryDeleteInput, deleteCategory } from "@/server/admin/catalog";
import { requireAdmin, requireStepUp } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Delete a category; `{moveTo}` moves its products first. Step-up required. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    return json(await deleteCategory(db, actor, idParam.parse((await ctx.params).id), categoryDeleteInput.parse(await readJson(req))));
  });
}
