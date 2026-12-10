import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { listMySellers } from "@/server/seller-views";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** Businesses the signed-in user belongs to (same list as the /seller page; mobile seller hub picker). */
export async function GET() {
  return handle(async () => {
    const actor = await requireUser();
    return json({ sellers: await listMySellers(db, actor) }, 200, { "Cache-Control": "private, no-store" });
  });
}
