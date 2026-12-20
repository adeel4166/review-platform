import { z } from "zod";
import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { addCategory, categoryInput, removeCategory } from "@/server/trending/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: add a category by pasting its Amazon list link. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await addCategory(db, actor.id, categoryInput.parse(await readJson(req)).url));
  });
}

/** Admin: remove a category they added. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    await removeCategory(db, actor.id, z.object({ key: z.string().min(1).max(64) }).strict().parse(await readJson(req)).key);
    return json({ ok: true });
  });
}
