import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { adminBilling, billingQuery } from "@/server/admin/billing";

export const dynamic = "force-dynamic";

/** Admin: subscriptions overview (status filter, page). */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    return json(await adminBilling(db, billingQuery.parse(Object.fromEntries(new URL(req.url).searchParams))));
  });
}
