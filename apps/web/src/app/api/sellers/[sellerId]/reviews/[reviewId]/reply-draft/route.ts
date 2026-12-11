import { db } from "@/server/db";
import { assertSellerPro } from "@/server/billing/service";
import { handle, json, readJson } from "@/server/http";
import { limitAiReplyDraft } from "@/server/ratelimit";
import { draftReply } from "@/server/seller-inbox";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Pro: AI draft of a reply. Nothing is posted; the member edits it and sends it through the normal moderated reply. */
export async function POST(req: Request, ctx: { params: Promise<{ sellerId: string; reviewId: string }> }) {
  return handle(async () => {
    await readJson(req);
    const actor = await requireUser();
    const p = await ctx.params;
    const sellerId = idParam.parse(p.sellerId);
    await assertSellerPro(db, actor, sellerId);
    await limitAiReplyDraft(sellerId);
    return json(await draftReply(db, actor, sellerId, idParam.parse(p.reviewId)));
  });
}
