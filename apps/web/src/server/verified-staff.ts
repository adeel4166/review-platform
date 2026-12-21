/**
 * Platform-admin bypass check for service code (seller dashboards, billing, review requests). Pure: no imports, so any helper can use it.
 * m3b-spec 2.9: every staff permission is inactive until the session has an enrolled AND verified second factor, the same rule
 * `requireAdmin` applies to the /api/admin routes. A bare role check would let a stolen admin password without 2FA read seller data.
 */
export interface StaffLike {
  role?: string | null;
  twoFactor?: { enrolled: boolean; verified: boolean } | null;
}

export const isAdminRole = (role: string | null | undefined): boolean => role === "admin" || role === "super_admin";

/** True only for ADMIN/SUPER_ADMIN whose session verified its second factor. */
export const isVerifiedAdmin = (a: StaffLike | null | undefined): boolean =>
  !!a && isAdminRole(a.role) && a.twoFactor?.enrolled === true && a.twoFactor.verified === true;
