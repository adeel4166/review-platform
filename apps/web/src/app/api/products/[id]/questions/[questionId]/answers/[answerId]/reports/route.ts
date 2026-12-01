import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { hashIp, ipOf, limitReport } from "@/server/ratelimit";
import { createSocialReport, socialReportInput } from "@/server/social-moderation";
import { requireVerifiedUser } from "@/server/verified-user";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Report an answer to a product question. Same rules as post reports. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; questionId: string; answerId: string }> }) {
  return handle(async () => {
    const actor = await requireVerifiedUser();
    const { id, questionId, answerId } = await ctx.params;
    const input = socialReportInput.parse(await readJson(req));
    const a = await db.productAnswer.findFirst({ where: { id: idParam.parse(answerId), questionId: idParam.parse(questionId), question: { productId: idParam.parse(id) } }, select: { id: true } });
    if (!a) throw new HttpError(404, "not_found", "This answer is no longer available");
    const ipHash = hashIp(ipOf(req));
    return json(await createSocialReport(db, actor.id, { answerId: a.id }, input, { ipHash, charge: () => limitReport(actor.id, ipHash) }), 202);
  });
}
