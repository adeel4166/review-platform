import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { handle, json } from "@/server/http";
import { limitPublicRead } from "@/server/ratelimit";
import { listFollowers } from "@/server/social";

export const runtime = "nodejs";
export async function GET(req: Request, ctx: { params: Promise<{ handle: string }> }) {
  return handle(async () => {
    await limitPublicRead(req);
    return json(await listFollowers(db, (await ctx.params).handle, (await requireUser()).id, "following", new URL(req.url).searchParams.get("cursor") ?? undefined));
  });
}
