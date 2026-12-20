import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { removeReview, reviewRemoveInput } from "@/server/admin/manage";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Admin: take a review down with a reason the author receives. Audited. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    const id = idParam.parse((await ctx.params).id);
    return json(await removeReview(db, actor, id, reviewRemoveInput.parse(await readJson(req))));
  });
}
