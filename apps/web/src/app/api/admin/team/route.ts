import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { staffPerformance } from "@/server/admin/audit";

export const dynamic = "force-dynamic";

/** Admin: staff roles and decisions over the last 7, 30 or 90 days. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const d = Number(new URL(req.url).searchParams.get("days"));
    return json(await staffPerformance(db, d === 7 || d === 90 ? d : 30));
  });
}
