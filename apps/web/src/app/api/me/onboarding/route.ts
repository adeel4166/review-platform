import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { completeOnboarding, getOnboarding, onboardingInput } from "@/server/onboarding";
import { requireUser } from "@/server/session";
import { unstable_update } from "@/server/auth";

export const runtime = "nodejs";

/** New-account setup: pre-filled values (GET) and finish (POST name, username, bio). Photos go through /api/me/profile-media. */
export async function GET() {
  return handle(async () => json(await getOnboarding(db, (await requireUser()).id), 200, { "Cache-Control": "private, no-store" }));
}
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireUser();
    const out = await completeOnboarding(db, actor.id, onboardingInput.parse(await readJson(req)));
    // Re-issue the session cookie (the jwt callback re-reads the user), so the middleware stops sending them to /welcome.
    await unstable_update({}).catch(() => undefined);
    return json(out);
  });
}
