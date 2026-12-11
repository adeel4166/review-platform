import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { announcementInput, sendAnnouncement } from "@/server/admin/announcements";
import { requireAdmin, requireStepUp } from "@/server/session";

export const runtime = "nodejs";

/** Broadcast an in-app + push announcement to all users, sellers or staff. Step-up required. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    return json(await sendAnnouncement(db, actor, announcementInput.parse(await readJson(req))), 201);
  });
}
