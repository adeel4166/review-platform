import { db } from "@/server/db";
import { handle } from "@/server/http";
import { auditCsv, auditFilter } from "@/server/admin/audit";
import { requireAdmin } from "@/server/session";

export const runtime = "nodejs";

/** CSV of the filtered audit trail (same filters as /admin/audit, max 10 000 rows). */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const csv = await auditCsv(db, auditFilter.parse(Object.fromEntries(new URL(req.url).searchParams)));
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="audit-log.csv"', "Cache-Control": "no-store" } });
  });
}
