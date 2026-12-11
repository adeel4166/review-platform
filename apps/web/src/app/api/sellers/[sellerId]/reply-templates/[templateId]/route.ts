import { db } from "@/server/db";
import { HttpError, handle, json } from "@/server/http";
import { isCrossOrigin } from "@/server/origin";
import { deleteReplyTemplate } from "@/server/seller-inbox";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

export async function DELETE(req: Request, ctx: { params: Promise<{ sellerId: string; templateId: string }> }) {
  return handle(async () => {
    if (isCrossOrigin(req)) throw new HttpError(403, "cross_origin", "Cross-origin request rejected");
    const actor = await requireUser();
    const p = await ctx.params;
    return json(await deleteReplyTemplate(db, actor, idParam.parse(p.sellerId), idParam.parse(p.templateId)));
  });
}
