import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { adminPlanAction, adminPlanOverview, applyAdminPlanAction } from "@/server/business-plans";
import { requireAdmin } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: upgrade requests, Pro businesses and sponsored products. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    return json(await adminPlanOverview(db));
  });
}

/** Admin: set a plan or a sponsorship (audited). */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    return json(await applyAdminPlanAction(db, actor, adminPlanAction.parse(await readJson(req))));
  });
}
