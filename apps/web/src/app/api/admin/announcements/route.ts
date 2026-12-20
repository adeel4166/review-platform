import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { announcementInput, sendAnnouncement } from "@/server/admin/announcements";
import { requireAdmin, requireStepUp } from "@/server/session";
import { listAnnouncements } from "@/server/admin/announcements";

export const runtime = "nodejs";

/** Broadcast an in-app + push announcement to all users, sellers or staff. Step-up required. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    return json(await sendAnnouncement(db, actor, announcementInput.parse(await readJson(req))), 201);
  });
}

/** Admin: sent announcements. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json({ items: await listAnnouncements(db) });
  });
}
