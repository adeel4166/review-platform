import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { setUserStatus, userStatusInput } from "@/server/admin/users";
import { requireAdmin, requireStepUp } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

/** Suspend / ban / reactivate an account (signs it out everywhere). Step-up required. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    const id = idParam.parse((await ctx.params).id);
    return json(await setUserStatus(db, actor, id, userStatusInput.parse(await readJson(req))));
  });
}
