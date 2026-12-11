import { db } from "@/server/db";
import { handle } from "@/server/http";
import { transparencyCsv, transparencyQuery, transparencyReport } from "@/server/admin/transparency";
import { requireAdmin } from "@/server/session";

export const runtime = "nodejs";

/** Transparency report for the last N days as CSV (counts only). */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const { days } = transparencyQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
    const csv = transparencyCsv(await transparencyReport(db, days));
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="transparency-${days}d.csv"`, "Cache-Control": "no-store" } });
  });
}
