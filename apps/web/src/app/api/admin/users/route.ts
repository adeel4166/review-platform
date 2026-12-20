import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { searchUsers, userSearchQuery } from "@/server/admin/users";

export const dynamic = "force-dynamic";

/** Admin: user directory (q, status, staff=1, page). */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    return json(await searchUsers(db, userSearchQuery.parse(Object.fromEntries(new URL(req.url).searchParams))));
  });
}
