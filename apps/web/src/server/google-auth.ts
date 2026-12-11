import { randomBytes } from "node:crypto";
import { systemClock } from "@rp/core";
import { siteSettings } from "./admin/settings";

/**
 * "Continue with Google" (Sprint 1). The app keeps JWT sessions without an Auth.js adapter, so a Google sign-in is mapped onto our
 * own users table here: only a Google-verified email is accepted; it signs in the account with that email, or creates one.
 *
 * T-02 (pre-registration hijack): an account with this email that was never verified may have been created by someone else with a
 * password. Google has just proven who owns the address, so that account is taken over cleanly: marked verified, its password is
 * removed (the owner can set one with "Forgot password?") and pending email tokens are invalidated.
 */
export interface GoogleProfile { email?: unknown; email_verified?: unknown; name?: unknown }

interface GoogleDb {
  user: {
    findUnique(a: unknown): Promise<{ id: string; status: string; emailVerifiedAt: Date | null } | null>;
    create(a: unknown): Promise<{ id: string; emailVerifiedAt: Date | null }>;
    update(a: unknown): Promise<{ id: string; emailVerifiedAt: Date | null }>;
  };
  emailVerificationToken: { updateMany(a: unknown): Promise<unknown> };
  $transaction<T>(fn: (tx: GoogleDb) => Promise<T>): Promise<T>;
}

/** The Google email when it is present and verified by Google; otherwise null (sign-in refused). */
export function verifiedGoogleEmail(profile: GoogleProfile | undefined | null): string | null {
  if (!profile || profile.email_verified !== true || typeof profile.email !== "string") return null;
  const email = profile.email.trim().toLowerCase();
  return email.length > 3 && email.length <= 254 && email.includes("@") ? email : null;
}

/** A free, valid handle (a-z0-9_, 3-32) derived from the email's local part. */
export async function freeHandle(db: Pick<GoogleDb, "user">, email: string): Promise<string> {
  let base = email.split("@")[0]!.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 24);
  if (base.length < 3) base = `user_${base}`.slice(0, 24);
  for (let i = 0; i < 8; i++) {
    const candidate = i === 0 ? base : `${base}_${randomBytes(3).toString("hex")}`;
    if (!(await db.user.findUnique({ where: { handle: candidate }, select: { id: true } }))) return candidate;
  }
  return `user_${randomBytes(6).toString("hex")}`;
}

/** Our user id + session version for a Google sign-in, or null when it must be refused (unverified email, suspended account). */
export async function resolveGoogleUser(db: GoogleDb, profile: GoogleProfile | undefined | null, now = systemClock.now()): Promise<{ id: string; sessionVersion: number } | null> {
  const email = verifiedGoogleEmail(profile);
  if (!email) return null;
  const version = (d: Date | null) => d?.getTime() ?? 0;
  const existing = await db.user.findUnique({ where: { email }, select: { id: true, status: true, emailVerifiedAt: true } });
  if (existing) {
    if (existing.status !== "ACTIVE") return null;
    if (existing.emailVerifiedAt) return { id: existing.id, sessionVersion: version(existing.emailVerifiedAt) };
    const taken = await db.$transaction(async (tx) => {
      await tx.emailVerificationToken.updateMany({ where: { userId: existing.id, consumedAt: null, invalidatedAt: null }, data: { invalidatedAt: now } });
      return tx.user.update({ where: { id: existing.id }, data: { emailVerifiedAt: now, passwordHash: null }, select: { id: true, emailVerifiedAt: true } });
    });
    return { id: taken.id, sessionVersion: version(taken.emailVerifiedAt) };
  }
  // New Google accounts are refused while an admin has paused sign-ups (existing accounts still sign in).
  if (!(await siteSettings(db as never)).registrationOpen) return null;
  const name = typeof profile?.name === "string" && profile.name.trim() ? profile.name.trim().slice(0, 64) : email.split("@")[0]!.slice(0, 64);
  const handle = await freeHandle(db, email);
  // The Google button sits under "By continuing you confirm you are 16+ and accept the Terms and Privacy Policy".
  const created = await db.user.create({
    data: { email, handle, displayName: name, emailVerifiedAt: now, termsAcceptedAt: now },
    select: { id: true, emailVerifiedAt: true },
  });
  return { id: created.id, sessionVersion: version(created.emailVerifiedAt) };
}

export const googleSignInEnabled = () => !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
