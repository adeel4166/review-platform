import { hashEmailToken, systemClock } from "@rp/core";
import { z } from "zod";
import { HttpError } from "./http";

/** A reset link is short-lived: one hour, single use (ADR-0016 token pattern: the worker mints the raw token, only its hash is stored). */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const PER_HOUR = 3;
const PER_DAY = 6;

export const resetRequestInput = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict();
export const resetConfirmInput = z.object({ token: z.string().min(20).max(128), newPassword: z.string().min(10).max(128) }).strict();

type TokenRow = { id: string; userId: string; purpose: string; email: string; sentAt: Date | null; consumedAt: Date | null; invalidatedAt: Date | null; expiresAt: Date };
export interface ResetDb {
  $transaction<T>(fn: (tx: ResetDb) => Promise<T>): Promise<T>;
  user: {
    findUnique(a: unknown): Promise<{ id: string; email: string; status: string; emailVerifiedAt: Date | null } | null>;
    update(a: unknown): Promise<unknown>;
  };
  emailVerificationToken: {
    findUnique(a: unknown): Promise<TokenRow | null>;
    updateMany(a: unknown): Promise<{ count: number }>;
    create(a: unknown): Promise<{ id: string }>;
    count(a: unknown): Promise<number>;
  };
  userSession: { updateMany(a: unknown): Promise<{ count: number }> };
  outboxEvent: { create(a: unknown): Promise<unknown> };
  auditLog: { create(a: unknown): Promise<unknown> };
}

/**
 * Forgot password, step 1. The caller always answers 202 with the same body, so the endpoint never reveals whether an address
 * has an account. Only ACTIVE accounts get a mail, at most 3 per hour / 6 per day; older open links are invalidated.
 */
export async function requestPasswordReset(db: ResetDb, email: string, now = systemClock.now()): Promise<"queued" | "ignored"> {
  const user = await db.user.findUnique({ where: { email }, select: { id: true, email: true, status: true, emailVerifiedAt: true } });
  if (!user || user.status !== "ACTIVE") return "ignored";
  const since = (ms: number) => ({ gt: new Date(now.getTime() - ms) });
  const [hour, day] = await Promise.all([
    db.emailVerificationToken.count({ where: { userId: user.id, purpose: "PASSWORD_RESET", createdAt: since(3_600_000) } }),
    db.emailVerificationToken.count({ where: { userId: user.id, purpose: "PASSWORD_RESET", createdAt: since(86_400_000) } }),
  ]);
  if (hour >= PER_HOUR || day >= PER_DAY) return "ignored";
  await db.$transaction(async (tx) => {
    await tx.emailVerificationToken.updateMany({ where: { userId: user.id, purpose: "PASSWORD_RESET", consumedAt: null, invalidatedAt: null }, data: { invalidatedAt: now } });
    const t = await tx.emailVerificationToken.create({
      data: { userId: user.id, purpose: "PASSWORD_RESET", email: user.email, expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS) },
      select: { id: true },
    });
    await tx.outboxEvent.create({ data: { type: "user.password_reset_requested", aggregateId: user.id, payload: { tokenId: t.id } } });
  });
  return "queued";
}

const invalid = () => new HttpError(400, "invalid_or_expired", "This reset link is invalid or has expired. Request a new one.");

/**
 * Forgot password, step 2. Every failure gives the same 400 (no oracle). On success: new password, link consumed, every other
 * reset link invalidated, every signed-in session revoked (whoever had the old password is logged out). The link proves control
 * of the mailbox, so an unverified address is marked verified too.
 */
export async function confirmPasswordReset(db: ResetDb, raw: string, newPasswordHash: string, now = systemClock.now()): Promise<void> {
  const row = await db.emailVerificationToken.findUnique({ where: { tokenHash: hashEmailToken(raw) } });
  if (!row || row.purpose !== "PASSWORD_RESET" || !row.sentAt || row.consumedAt || row.invalidatedAt || row.expiresAt <= now) throw invalid();
  await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: row.userId }, select: { id: true, email: true, status: true, emailVerifiedAt: true } });
    if (!user || user.email !== row.email || user.status !== "ACTIVE") throw invalid();
    const claimed = await tx.emailVerificationToken.updateMany({
      where: { id: row.id, consumedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (claimed.count !== 1) throw invalid();
    await tx.user.update({ where: { id: user.id }, data: { passwordHash: newPasswordHash, ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: now }) } });
    await tx.emailVerificationToken.updateMany({ where: { userId: user.id, purpose: "PASSWORD_RESET", consumedAt: null, invalidatedAt: null }, data: { invalidatedAt: now } });
    await tx.userSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now, revokeReason: "password_reset" } });
    await tx.auditLog.create({ data: { actorType: "USER", actorId: user.id, action: "user.password_reset", entityType: "User", entityId: user.id } });
  });
}
