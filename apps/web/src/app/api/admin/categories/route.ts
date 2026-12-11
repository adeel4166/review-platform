import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { categoryInput, createCategory } from "@/server/admin/catalog";
import { requireAdmin } from "@/server/session";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await createCategory(db, actor, categoryInput.parse(await readJson(req))), 201);
  });
}
