import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { getAdminDashboard } from "@/server/admin/dashboard";
import { requireAdmin } from "@/server/session";

export const dynamic = "force-dynamic";

/** Admin: waiting counters, user/content/revenue numbers and 14-day trends (mobile admin console). */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json(await getAdminDashboard(db));
  });
}
