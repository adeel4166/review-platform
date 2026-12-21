import { redirect } from "next/navigation";
import { auth, type AppRole } from "./auth";
import { db } from "./db";
import { isVerifiedAdmin } from "./verified-staff";

const STAFF_ROLES: ReadonlySet<string> = new Set(["moderator", "senior_moderator", "admin", "super_admin"]);
const ADMIN_ROLES: ReadonlySet<string> = new Set(["admin", "super_admin"]);

/** Where staff without a verified second factor are sent: the setup page enrols 2FA (staff pages and APIs stay closed until then). */
export const STAFF_2FA_SETUP = "/account/security/2fa/setup";

type PageUser = { id: string; role: AppRole; handle?: string; twoFactor: { enrolled: boolean; verified: boolean } };

/** Page-level role guards: sign-in redirect with callback; non-matching roles bounce cleanly (APIs enforce roles independently). */
export async function pageUser(callback: string): Promise<PageUser> {
  const s = await auth();
  if (!s?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(callback)}`);
  return { id: s.user.id, role: s.user.role ?? "user", handle: s.user.handle, twoFactor: s.user.twoFactor ?? { enrolled: false, verified: false } };
}

/**
 * m3b-spec 2.9 on pages too: staff pages read data straight from the database (user emails, audit log, billing), so the same rule as
 * `requireAdmin`/`requireModerator` applies here. Without an enrolled and verified second factor the page is not rendered.
 */
export function staffPageVerdict(u: Pick<PageUser, "role" | "twoFactor">, roles: ReadonlySet<string>): "ok" | "not_staff" | "needs_2fa" {
  if (!roles.has(u.role)) return "not_staff";
  return u.twoFactor.enrolled && u.twoFactor.verified ? "ok" : "needs_2fa";
}

function guard(u: PageUser, roles: ReadonlySet<string>): PageUser {
  const v = staffPageVerdict(u, roles);
  if (v === "not_staff") redirect("/");
  if (v === "needs_2fa") redirect(STAFF_2FA_SETUP);
  return u;
}

/** Moderator+ guard (MODERATOR, SENIOR_MODERATOR, ADMIN, SUPER_ADMIN) with a verified second factor. */
export async function pageModerator(callback: string) {
  return guard(await pageUser(callback), STAFF_ROLES);
}

/** Admin+ guard (ADMIN, SUPER_ADMIN) with a verified second factor. */
export async function pageStaff(callback: string) {
  return guard(await pageUser(callback), ADMIN_ROLES);
}

/** Seller guard: requires at least one SellerMember row (or a 2FA-verified admin/super_admin), otherwise redirects to /sellers/new. */
export async function pageSeller(callback: string) {
  const u = await pageUser(callback);
  if (isVerifiedAdmin(u)) return u;
  const member = await db.sellerMember.findFirst({ where: { userId: u.id }, select: { sellerId: true } });
  if (!member) redirect("/sellers/new");
  return u;
}
