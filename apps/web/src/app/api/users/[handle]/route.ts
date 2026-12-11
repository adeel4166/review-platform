import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { handle, json } from "@/server/http";
import { profileHeaderExtras } from "@/server/profile-header";
import { limitPublicRead } from "@/server/ratelimit";
import { getPublicProfile } from "@/server/social";

export const runtime = "nodejs";
export async function GET(req: Request, ctx: { params: Promise<{ handle: string }> }) {
  return handle(async () => {
    await limitPublicRead(req);
    const viewerId = (await requireUser()).id;
    const profile = await getPublicProfile(db, (await ctx.params).handle, viewerId);
    // Mobile: id, avatar/cover URLs and the viewer's follow/block state (additive; the web page reads the helpers directly).
    return json({ ...profile, ...(await profileHeaderExtras(db, profile, viewerId)) });
  });
}
