import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Navigation hint only: does the signed-in user belong to any business? (Every seller page and API still authorises itself.) */
export async function GET() {
  return handle(async () => {
    const actor = await requireUser();
    const member = await db.sellerMember.findFirst({ where: { userId: actor.id }, select: { sellerId: true } });
    return json({ isSeller: !!member });
  });
}
