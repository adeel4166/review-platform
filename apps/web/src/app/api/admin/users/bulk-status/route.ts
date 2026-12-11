import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { bulkSetUserStatus, bulkStatusInput } from "@/server/admin/users";
import { requireAdmin, requireStepUp } from "@/server/session";

export const runtime = "nodejs";

/** Fraud center: the same status for a whole cluster of accounts (max 100). Step-up required. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = requireStepUp(await requireAdmin());
    return json(await bulkSetUserStatus(db, actor, bulkStatusInput.parse(await readJson(req))));
  });
}
