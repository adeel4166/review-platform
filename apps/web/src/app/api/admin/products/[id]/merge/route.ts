import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { mergeProducts, productMergeInput } from "@/server/admin/catalog";
import { requireAdmin, requireStepUp } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Merge this duplicate into `{targetId}` (reviews move, the page redirects). Step-up required. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    return json(await mergeProducts(db, actor, idParam.parse((await ctx.params).id), productMergeInput.parse(await readJson(req))));
  });
}
