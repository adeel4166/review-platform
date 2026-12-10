import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { listCategoryCounts } from "@/server/home-stats";
import { limitPublicRead } from "@/server/ratelimit";

export const runtime = "nodejs";

/** All categories with their ACTIVE product counts, biggest first (product filter chips in the mobile app). */
export async function GET(req: Request) {
  return handle(async () => {
    await limitPublicRead(req);
    return json({ categories: await listCategoryCounts(db, 200) }, 200, { "Cache-Control": "public, max-age=60" });
  });
}
