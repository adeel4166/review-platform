import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requestUpgrade } from "@/server/business-plans";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** The business owner asks to move to Pro; an admin activates it after payment. */
export async function POST(_req: Request, { params }: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    return json(await requestUpgrade(db, actor, (await params).sellerId), 202);
  });
}
