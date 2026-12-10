import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { bookmarksToJson, listMyBookmarks } from "@/server/my-library";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** The signed-in user's saved posts (mobile app "Saved" tab). */
export async function GET() {
  return handle(async () => {
    const actor = await requireUser();
    return json(bookmarksToJson(await listMyBookmarks(db, actor.id)), 200, { "Cache-Control": "private, no-store" });
  });
}
