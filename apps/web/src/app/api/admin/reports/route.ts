import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { listReportedContent } from "@/server/admin/reports";

export const dynamic = "force-dynamic";

/** Admin: reviews/replies that users reported. Keep = POST moderation/[id]/dismiss-reports, Delete = POST moderation/[id]/remove. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json({ items: await listReportedContent(db) });
  });
}
