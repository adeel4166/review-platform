import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { FEED_FILTERS, feedToJson, loadFeed, type FeedFilter } from "@/server/feed";
import { HttpError, handle, json } from "@/server/http";
import { limitPublicRead } from "@/server/ratelimit";

export const runtime = "nodejs";

/**
 * Home feed for API clients (mobile app): `GET /api/feed?filter=all|following|media|reviews&before=<epoch ms>`.
 * Same data as the web `/` feed. Public; "following" needs a signed-in viewer. Page with `nextBefore`.
 */
export async function GET(req: Request) {
  return handle(async () => {
    await limitPublicRead(req);
    const sp = new URL(req.url).searchParams;
    const rawFilter = sp.get("filter") ?? "all";
    if (!FEED_FILTERS.includes(rawFilter as FeedFilter)) throw new HttpError(400, "validation_error", "Unknown feed filter");
    const filter = rawFilter as FeedFilter;
    const beforeMs = Number(sp.get("before"));
    const before = Number.isFinite(beforeMs) && beforeMs > 0 ? beforeMs : undefined;
    // Guests may read the feed (published items only, as on the web `/`). A pending second factor is still refused.
    const viewerId = await requireUser().then((a) => a.id, (e: unknown) => {
      if (e instanceof HttpError && e.code === "unauthenticated") return null;
      throw e;
    });
    if (filter === "following" && !viewerId) throw new HttpError(401, "unauthenticated", "Sign in required");
    return json(feedToJson(await loadFeed(db, { viewerId, filter, before }), viewerId), 200, { "Cache-Control": "private, no-store" });
  });
}
