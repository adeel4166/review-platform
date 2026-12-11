import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { listSellerDisputes } from "@/server/seller-inbox";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Reviews the business's members reported, with the moderation status. Members only. */
export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    return json({ items: await listSellerDisputes(db, actor, idParam.parse((await ctx.params).sellerId)) });
  });
}
