import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { decideSocial, socialDecisionInput } from "@/server/social-moderation";

export const runtime = "nodejs";

/** Admin: keep (goes live) or remove (author is told why) a post, comment or notice. Audited. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await decideSocial(db, actor, socialDecisionInput.parse(await readJson(req))));
  });
}
