import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { editUser, userEditInput } from "@/server/admin/manage";
import { idParam } from "@/server/validation";
import { getUserDetail } from "@/server/admin/users";
import { getUserContent } from "@/server/admin/detail";

export const runtime = "nodejs";

/** Admin: edit a user's public profile (name, bio, photo). Audited. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin();
    const id = idParam.parse((await ctx.params).id);
    return json(await editUser(db, actor, id, userEditInput.parse(await readJson(req))));
  });
}

/** Admin: one user with penalties/sessions plus their reviews, posts and comments. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireAdmin();
    const id = idParam.parse((await ctx.params).id);
    const detail = await getUserDetail(db, id);
    if (!detail) throw new HttpError(404, "not_found", "User not found");
    return json({ ...detail, content: await getUserContent(db, id) });
  });
}
