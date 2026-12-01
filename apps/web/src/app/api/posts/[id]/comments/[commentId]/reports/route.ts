import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { hashIp, ipOf, limitReport } from "@/server/ratelimit";
import { createSocialReport, socialReportInput } from "@/server/social-moderation";
import { requireVerifiedUser } from "@/server/verified-user";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Report a comment on a post. Same rules as post reports. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; commentId: string }> }) {
  return handle(async () => {
    const actor = await requireVerifiedUser();
    const { id, commentId } = await ctx.params;
    const input = socialReportInput.parse(await readJson(req));
    const owned = await db.socialPostComment.findFirst({ where: { id: idParam.parse(commentId), postId: idParam.parse(id) }, select: { id: true } });
    if (!owned) throw new HttpError(404, "not_found", "This comment is no longer available");
    const ipHash = hashIp(ipOf(req));
    return json(await createSocialReport(db, actor.id, { commentId: owned.id }, input, { ipHash, charge: () => limitReport(actor.id, ipHash) }), 202);
  });
}
