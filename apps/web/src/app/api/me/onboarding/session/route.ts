import { handle, json, readJson } from "@/server/http";
import { requireUser } from "@/server/session";
import { unstable_update } from "@/server/auth";

export const runtime = "nodejs";

/**
 * Re-issues this browser's session cookie from the database. Used by /welcome when the setup was already finished elsewhere
 * (e.g. in the app), so the middleware stops redirecting this browser to /welcome.
 */
export async function POST(req: Request) {
  return handle(async () => {
    await requireUser();
    await readJson(req); // CSRF origin + JSON content-type check
    await unstable_update({}).catch(() => undefined);
    return json({ ok: true });
  });
}
