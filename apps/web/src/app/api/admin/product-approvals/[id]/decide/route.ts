import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { decidePendingProduct, productDecisionInput } from "@/server/product-approvals";
import { requireAdmin } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Admin: approve (goes live) or reject (removed, reason required) one pending seller listing. Audited. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    const input = productDecisionInput.parse(await readJson(req));
    return json(await decidePendingProduct(db, actor, idParam.parse((await ctx.params).id), input));
  });
}
