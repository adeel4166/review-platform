import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { listEnforcement } from "@/server/admin/detail";

export const dynamic = "force-dynamic";

/** Admin: penalty history (active and ended). */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json({ items: await listEnforcement(db) });
  });
}
