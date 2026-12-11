import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { handle, json } from "@/server/http";
import { loadHome } from "@/server/home";
import { limitPublicRead } from "@/server/ratelimit";

export const runtime = "nodejs";

/** Discovery data for the mobile home screen: categories, trending products, site stats, suggested creators (signed in). */
export async function GET(req: Request) {
  return handle(async () => {
    await limitPublicRead(req);
    return json(await loadHome(db, (await requireUser()).id), 200, { "Cache-Control": "private, no-store" });
  });
}
