import { describe, expect, it, vi } from "vitest";
import { hashEmailToken } from "@rp/core";
import { HttpError } from "./http";
import { confirmPasswordReset, requestPasswordReset, resetRequestInput, type ResetDb } from "./password-reset";

const now = new Date("2026-12-01T12:00:00Z");
const later = (ms: number) => new Date(now.getTime() + ms);

function fakeDb(opts: { user?: { status?: string; verified?: boolean } | null; recent?: number; token?: Partial<{ purpose: string; sentAt: Date | null; consumedAt: Date | null; expiresAt: Date; email: string }>; claim?: number } = {}) {
  const user = opts.user === null ? null : { id: "u1", email: "a@b.co", status: opts.user?.status ?? "ACTIVE", emailVerifiedAt: opts.user?.verified === false ? null : now };
  const token = { id: "t1", userId: "u1", purpose: "PASSWORD_RESET", email: "a@b.co", sentAt: now, consumedAt: null, invalidatedAt: null, expiresAt: later(60_000), ...opts.token };
  const db = {
    user: { findUnique: vi.fn(async () => user), update: vi.fn(async () => ({})) },
    emailVerificationToken: {
      findUnique: vi.fn(async (a: { where: { tokenHash: string } }) => (a.where.tokenHash === hashEmailToken("x".repeat(32)) ? token : null)),
      updateMany: vi.fn(async () => ({ count: opts.claim ?? 1 })),
      create: vi.fn(async () => ({ id: "t2" })),
      count: vi.fn(async () => opts.recent ?? 0),
    },
    userSession: { updateMany: vi.fn(async () => ({ count: 2 })) },
    outboxEvent: { create: vi.fn(async () => ({})) },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: async <T,>(fn: (tx: ResetDb) => Promise<T>) => fn(db as unknown as ResetDb),
  };
  return db;
}
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof HttpError ? e.code : String(e)));

describe("requestPasswordReset", () => {
  it("queues a mail for an active account", async () => {
    const db = fakeDb();
    expect(await requestPasswordReset(db as unknown as ResetDb, "a@b.co", now)).toBe("queued");
    expect(db.outboxEvent.create).toHaveBeenCalledWith({ data: { type: "user.password_reset_requested", aggregateId: "u1", payload: { tokenId: "t2" } } });
  });
  it("does nothing (silently) for unknown, suspended or rate-limited accounts", async () => {
    for (const db of [fakeDb({ user: null }), fakeDb({ user: { status: "SUSPENDED" } }), fakeDb({ recent: 3 })]) {
      expect(await requestPasswordReset(db as unknown as ResetDb, "a@b.co", now)).toBe("ignored");
      expect(db.outboxEvent.create).not.toHaveBeenCalled();
    }
  });
  it("normalises the email", () => {
    expect(resetRequestInput.parse({ email: "  A@B.Co " }).email).toBe("a@b.co");
  });
});

describe("confirmPasswordReset", () => {
  const raw = "x".repeat(32);
  it("sets the password, revokes every session and audits", async () => {
    const db = fakeDb();
    await confirmPasswordReset(db as unknown as ResetDb, raw, "HASH", now);
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { passwordHash: "HASH" } });
    expect(db.userSession.updateMany).toHaveBeenCalledWith({ where: { userId: "u1", revokedAt: null }, data: { revokedAt: now, revokeReason: "password_reset" } });
    expect(db.auditLog.create).toHaveBeenCalledOnce();
  });
  it("marks an unverified email verified (the link proves the mailbox)", async () => {
    const db = fakeDb({ user: { verified: false } });
    await confirmPasswordReset(db as unknown as ResetDb, raw, "HASH", now);
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { passwordHash: "HASH", emailVerifiedAt: now } });
  });
  it("rejects unknown, wrong-purpose, unsent, used, expired or raced links with one error", async () => {
    const cases = [
      [fakeDb(), "y".repeat(32)],
      [fakeDb({ token: { purpose: "ACCOUNT_EMAIL" } }), raw],
      [fakeDb({ token: { sentAt: null } }), raw],
      [fakeDb({ token: { consumedAt: now } }), raw],
      [fakeDb({ token: { expiresAt: now } }), raw],
      [fakeDb({ claim: 0 }), raw],
      [fakeDb({ token: { email: "old@b.co" } }), raw],
    ] as const;
    for (const [db, token] of cases) expect(await code(confirmPasswordReset(db as unknown as ResetDb, token, "HASH", now))).toBe("invalid_or_expired");
  });
});
