import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { saveStoreSettings, settingsInput, usageReport } from "@/server/find/store-search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: today's scraping credits, the last two weeks and the daily limit. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json(await usageReport(db));
  });
}

/** Admin: turn store results on or off and set the daily credit limit. Audited. */
export async function PUT(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await saveStoreSettings(db, actor, settingsInput.parse(await readJson(req))));
  });
}
