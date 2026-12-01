import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { hashIp, ipOf, limitReport } from "@/server/ratelimit";
import { createSocialReport, socialReportInput } from "@/server/social-moderation";
import { requireVerifiedUser } from "@/server/verified-user";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Report a photo post or reel. 202 for new and repeated reports alike; enough weighted reports hide it for a moderator. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireVerifiedUser();
    const input = socialReportInput.parse(await readJson(req));
    const ipHash = hashIp(ipOf(req));
    return json(await createSocialReport(db, actor.id, { postId: idParam.parse((await ctx.params).id) }, input, { ipHash, charge: () => limitReport(actor.id, ipHash) }), 202);
  });
}
