import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { searchSellers, sellerSearchQuery } from "@/server/admin/sellers";

export const dynamic = "force-dynamic";

/** Admin: business directory (q, status, warned=1, page). */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    return json(await searchSellers(db, sellerSearchQuery.parse(Object.fromEntries(new URL(req.url).searchParams))));
  });
}
