import { redirect } from "next/navigation";
import { auth, type AppRole } from "./auth";
import { db } from "./db";

const STAFF_ROLES: ReadonlySet<string> = new Set(["moderator", "senior_moderator", "admin", "super_admin"]);
const ADMIN_ROLES: ReadonlySet<string> = new Set(["admin", "super_admin"]);

/** Page-level role guards: sign-in redirect with callback; non-matching roles bounce cleanly (APIs enforce roles independently). */
export async function pageUser(callback: string): Promise<{ id: string; role: AppRole; handle?: string }> {
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(callback)}`);
  return { id: s.user.id, role: s.user.role ?? "user", handle: s.user.handle };
}

/** Moderator+ guard (MODERATOR, SENIOR_MODERATOR, ADMIN, SUPER_ADMIN). */
export async function pageModerator(callback: string) {
  const u = await pageUser(callback);
  if (!STAFF_ROLES.has(u.role)) redirect("/");
  return u;
}

/** Admin+ guard (ADMIN, SUPER_ADMIN). */
export async function pageStaff(callback: string) {
  const u = await pageUser(callback);
  if (!ADMIN_ROLES.has(u.role)) redirect("/");
  return u;
}

/** Seller guard: requires at least one SellerMember row (or admin/super_admin), otherwise redirects to /sellers/new. */
export async function pageSeller(callback: string) {
  const u = await pageUser(callback);
  if (ADMIN_ROLES.has(u.role)) return u;
  const member = await db.sellerMember.findFirst({ where: { userId: u.id }, select: { sellerId: true } });
  if (!member) redirect("/sellers/new");
  return u;
}
