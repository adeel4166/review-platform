import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { productSearchQuery, searchProducts } from "@/server/admin/catalog";

export const dynamic = "force-dynamic";

/** Admin: catalog product search (q, status, page). */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    return json(await searchProducts(db, productSearchQuery.parse(Object.fromEntries(new URL(req.url).searchParams))));
  });
}
