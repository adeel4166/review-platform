import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { createReplyTemplate, listReplyTemplates, templateInput } from "@/server/seller-inbox";
import { requireUser } from "@/server/session";
import { idParam } from "@/server/validation";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const actor = await requireUser();
    return json({ items: await listReplyTemplates(db, actor, idParam.parse((await ctx.params).sellerId)) });
  });
}

/** Saved reply text (`{name}` and `{product}` placeholders). Any member; up to 20 per business. */
export async function POST(req: Request, ctx: { params: Promise<{ sellerId: string }> }) {
  return handle(async () => {
    const body = await readJson(req);
    const actor = await requireUser();
    return json(await createReplyTemplate(db, actor, idParam.parse((await ctx.params).sellerId), templateInput.parse(body)), 201);
  });
}
