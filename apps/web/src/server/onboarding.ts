import { BIO_MAX, cloudinaryDeliveryUrl, systemClock } from "@rp/core";
import { z } from "zod";
import type { Db } from "./db";
import { HttpError } from "./http";

/**
 * New-account setup, like Instagram: right after sign-up (password or Google) the user picks a name and a username and may add
 * a profile photo, a cover photo and a short bio. Until `profileCompletedAt` is set the web and the app send them to /welcome.
 * The username chosen here does not start the 30-day handle-change limit.
 */
export const HANDLE_RE = /^[a-z0-9_]{3,32}$/;

export const onboardingInput = z.object({
  displayName: z.string().trim().min(1, "Please enter your name").max(64),
  handle: z.string().trim().toLowerCase().regex(HANDLE_RE, "Use 3-32 letters, numbers or _"),
  bio: z.string().trim().max(BIO_MAX).optional().nullable(),
}).strict();

const RESERVED = new Set(["admin", "administrator", "support", "help", "api", "login", "register", "settings", "welcome", "root", "staff", "moderator", "official", "system", "null", "undefined"]);

function mediaUrl(key: string | null, env: Record<string, string | undefined>) {
  const cloud = env.MEDIA_PUBLIC_STORE === "cloudinary" ? env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;
  return key && cloud ? cloudinaryDeliveryUrl(cloud, key) : null;
}

/** `GET /api/me/onboarding`: what the setup screen pre-fills (Google name, generated username, any uploaded photos). */
export async function getOnboarding(db: Db, userId: string, env: Record<string, string | undefined> = process.env) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { handle: true, displayName: true, bio: true, avatarKey: true, coverKey: true, profileCompletedAt: true } });
  return {
    handle: u.handle, displayName: u.displayName, bio: u.bio,
    avatarUrl: mediaUrl(u.avatarKey, env), coverUrl: mediaUrl(u.coverKey, env),
    profileComplete: !!u.profileCompletedAt,
  };
}

/** Username availability for the live check on the setup screen (the caller's own current handle counts as available). */
export async function handleAvailable(db: Db, userId: string, raw: string): Promise<{ handle: string; valid: boolean; available: boolean }> {
  const handle = raw.trim().toLowerCase();
  if (!HANDLE_RE.test(handle) || RESERVED.has(handle)) return { handle, valid: false, available: false };
  const other = await db.user.findUnique({ where: { handle }, select: { id: true } });
  return { handle, valid: true, available: !other || other.id === userId };
}

/** `POST /api/me/onboarding`: saves name, username and bio and marks the setup finished. */
export async function completeOnboarding(db: Db, userId: string, input: z.infer<typeof onboardingInput>, now = systemClock.now()) {
  const cur = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { handle: true, profileCompletedAt: true } });
  if (input.handle !== cur.handle && RESERVED.has(input.handle)) throw new HttpError(409, "handle_taken", "That username is taken");
  // Once set up, username changes go through the profile editor and its 30-day limit.
  if (cur.profileCompletedAt && input.handle !== cur.handle) throw new HttpError(409, "already_complete", "Your profile is already set up. Change your username from Edit profile.");
  try {
    await db.user.update({
      where: { id: userId },
      data: { displayName: input.displayName, handle: input.handle, bio: input.bio ? input.bio : null, profileCompletedAt: cur.profileCompletedAt ?? now },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new HttpError(409, "handle_taken", "That username is taken");
    throw e;
  }
  return getOnboarding(db, userId);
}
