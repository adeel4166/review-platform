import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { inboxQuery, loadReviewInbox } from "@/server/seller-inbox";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Review inbox: `?filter=all|unreplied|low|verified|disputed&productId=&page=`. Members only. */
export async function GET(req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    const q = inboxQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
    return json(await loadReviewInbox(db, actor, idParam.parse((await ctx.params).sellerId), q));
  });
}
