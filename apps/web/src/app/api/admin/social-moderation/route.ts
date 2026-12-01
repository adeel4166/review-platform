import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { listSocialQueue } from "@/server/social-moderation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: posts waiting for approval, reported or hidden posts and comments, and notices about other pages. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json(await listSocialQueue(db));
  });
}
