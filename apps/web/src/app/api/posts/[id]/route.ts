import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { HttpError, handle, json } from "@/server/http";
import { loadPostDetail, postDetailToJson } from "@/server/post-detail";
import { limitPublicRead } from "@/server/ratelimit";

export const runtime = "nodejs";

/** Single published photo post / reel for API clients (mobile app), with the viewer's like/save/follow state. Public. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await limitPublicRead(req);
    const { id } = await ctx.params;
    const detail = await loadPostDetail(db, id, (await requireUser()).id);
    if (!detail) throw new HttpError(404, "not_found", "Post not found");
    return json(postDetailToJson(detail), 200, { "Cache-Control": "private, no-store" });
  });
}
