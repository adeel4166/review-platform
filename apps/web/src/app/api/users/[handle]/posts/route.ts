import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { HttpError, handle, json } from "@/server/http";
import { userPostsToJson } from "@/server/profile-posts";
import { limitPublicRead } from "@/server/ratelimit";
import { listUserPosts } from "@/server/social";

export const runtime = "nodejs";

/** A user's published photo posts or reels for the mobile profile grids: `?type=posts` (default) or `?type=reels`. */
export async function GET(req: Request, ctx: { params: Promise<{ handle: string }> }) {
  return handle(async () => {
    await limitPublicRead(req);
    const type = new URL(req.url).searchParams.get("type") ?? "posts";
    if (type !== "posts" && type !== "reels") throw new HttpError(400, "validation_error", "type must be posts or reels");
    const posts = await listUserPosts(db, (await ctx.params).handle, (await requireUser()).id, type === "reels" ? "REEL" : undefined);
    return json(userPostsToJson(posts));
  });
}
