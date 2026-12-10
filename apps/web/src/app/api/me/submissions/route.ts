import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { listMySubmissions, submissionsToJson } from "@/server/my-library";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** The signed-in user's own reviews (with moderation status) and the decisions on their content. */
export async function GET() {
  return handle(async () => {
    const actor = await requireUser();
    return json(submissionsToJson(await listMySubmissions(db, actor.id)), 200, { "Cache-Control": "private, no-store" });
  });
}
