import { bootstrapModerationConfig, moderationConfigState } from "@/server/approvals";
import { handle, json, readJson } from "@/server/http";
import { clock, m6db, staffOf } from "@/server/m6-routes";
import { requireAdmin } from "@/server/session";

export const runtime = "nodejs";

/** QA C1/C2: is a moderation config active, and may the only admin activate the default one alone? */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json(await moderationConfigState(m6db));
  });
}

/** Single-admin bootstrap of the shipped default config (step-up; refused once a config was ever active or a 2nd admin exists). */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    await readJson(req); // CSRF origin + JSON content-type check
    return json(await bootstrapModerationConfig(m6db, staffOf(actor), clock), 201);
  });
}
