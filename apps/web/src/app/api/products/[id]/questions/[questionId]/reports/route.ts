import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { hashIp, ipOf, limitReport } from "@/server/ratelimit";
import { createSocialReport, socialReportInput } from "@/server/social-moderation";
import { requireVerifiedUser } from "@/server/verified-user";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Report a product question. Same rules as post reports (202, idempotent, weighted auto-hide). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; questionId: string }> }) {
  return handle(async () => {
    const actor = await requireVerifiedUser();
    const { id, questionId } = await ctx.params;
    const input = socialReportInput.parse(await readJson(req));
    const q = await db.productQuestion.findFirst({ where: { id: idParam.parse(questionId), productId: idParam.parse(id) }, select: { id: true } });
    if (!q) throw new HttpError(404, "not_found", "This question is no longer available");
    const ipHash = hashIp(ipOf(req));
    return json(await createSocialReport(db, actor.id, { questionId: q.id }, input, { ipHash, charge: () => limitReport(actor.id, ipHash) }), 202);
  });
}
