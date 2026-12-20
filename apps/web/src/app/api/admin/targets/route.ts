import { z } from "zod";
import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { findTargets } from "@/server/admin/detail";

export const runtime = "nodejs";

const query = z.object({ kind: z.enum(["user", "seller"]), q: z.string().trim().min(2).max(120) });

/** Admin: find a user or business by name for the enforcement form. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const p = query.parse(Object.fromEntries(new URL(req.url).searchParams));
    return json({ items: await findTargets(db, p.kind, p.q) });
  });
}
