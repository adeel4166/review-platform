import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { revokeUserSessions } from "@/server/admin/users";
import { requireAdmin } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Sign a user out on every device (status unchanged). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    await readJson(req);
    return json(await revokeUserSessions(db, actor, idParam.parse((await ctx.params).id)));
  });
}
