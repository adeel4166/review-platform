import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { listPendingProducts } from "@/server/product-approvals";
import { requireAdmin } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: seller listings waiting for approval (unverified businesses' new or restored products), oldest first. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json({ items: await listPendingProducts(db) });
  });
}
