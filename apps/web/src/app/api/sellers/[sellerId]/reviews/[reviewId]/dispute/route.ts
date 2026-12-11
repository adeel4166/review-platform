import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { createSellerDispute, disputeInput } from "@/server/seller-inbox";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Owner/manager asks moderators to check a review (a normal report; the review stays live until decided). 20 per 30 days. */
export async function POST(req: Request, ctx: { params: Promise<{ sellerId: string; reviewId: string }> }) {
  return handle(async () => {
    const body = await readJson(req);
    const actor = await requireUser();
    const p = await ctx.params;
    return json(await createSellerDispute(db, actor, idParam.parse(p.sellerId), idParam.parse(p.reviewId), disputeInput.parse(body)), 202);
  });
}
