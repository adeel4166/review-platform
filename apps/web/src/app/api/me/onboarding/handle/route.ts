import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { handleAvailable } from "@/server/onboarding";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** Live username check for the setup screen: `?handle=` -> `{ handle, valid, available }`. */
export async function GET(req: Request) {
  return handle(async () => {
    const actor = await requireUser();
    const h = new URL(req.url).searchParams.get("handle") ?? "";
    return json(await handleAvailable(db, actor.id, h.slice(0, 64)), 200, { "Cache-Control": "private, no-store" });
  });
}
