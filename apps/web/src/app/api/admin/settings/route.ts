import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { readSiteSettings, settingsPatch, updateSiteSettings } from "@/server/admin/settings";
import { requireAdmin, requireStepUp } from "@/server/session";

export const runtime = "nodejs";

export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json(await readSiteSettings(db));
  });
}

/** Change site switches (banner, sign-ups, post approval). Step-up required. */
export async function PUT(req: Request) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    return json(await updateSiteSettings(db, actor, settingsPatch.parse(await readJson(req))));
  });
}
