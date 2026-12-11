import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { handle, json } from "@/server/http";
import { limitPublicRead } from "@/server/ratelimit";
import { listUserReviews } from "@/server/social";

export const runtime = "nodejs";
export async function GET(req: Request, ctx: { params: Promise<{ handle: string }> }) {
  return handle(async () => {
    await limitPublicRead(req);
    const q = new URL(req.url).searchParams;
    return json(await listUserReviews(db, (await ctx.params).handle, (await requireUser()).id, { verified: q.get("verified") === "true", sort: q.get("sort") === "helpful" ? "helpful" : "recent" }));
  });
}
