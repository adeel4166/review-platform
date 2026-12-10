import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { clock } from "@/server/m6-routes";
import { getDecisionNotice } from "@/server/m6-ui";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Statement of reasons for a decision on the caller's own content (same data as the /decisions/[id] page; mobile app). 404 for others. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    return json(await getDecisionNotice(db, user.id, idParam.parse((await ctx.params).id), clock.now()), 200, { "Cache-Control": "private, no-store" });
  });
}
