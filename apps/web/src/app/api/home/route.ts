import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { loadHome } from "@/server/home";
import { limitPublicRead } from "@/server/ratelimit";
import { optionalUserId } from "@/server/viewer";

export const runtime = "nodejs";

/** Discovery data for the mobile home screen: categories, trending products, site stats, suggested creators (signed in). */
export async function GET(req: Request) {
  return handle(async () => {
    await limitPublicRead(req);
    return json(await loadHome(db, await optionalUserId()), 200, { "Cache-Control": "private, no-store" });
  });
}
