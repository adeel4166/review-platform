import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialPostStatus, initialSocialPostStatus, resolveNoticeUrl, createSocialReport, AUTO_HIDE_WEIGHT, noticeInput } from "./social-moderation";
import { createInviteToken, verifyInviteToken, INVITE_TTL_MS } from "./review-invites";
import { freeHandle, resolveGoogleUser, verifiedGoogleEmail } from "./google-auth";
import { verifyTurnstile } from "./turnstile";
import { registerInput } from "./validation";
import { HttpError } from "./http";

const NOW = new Date("2026-12-01T10:00:00Z");

describe("Sprint 1: who is pre-moderated", () => {
  it("LOW trust always waits; NEW waits until 3 approved posts; MEDIUM/HIGH go live", () => {
    expect(initialPostStatus({ trustBand: "LOW" }, 50)).toBe("PENDING");
    expect(initialPostStatus({ trustBand: "NEW" }, 0)).toBe("PENDING");
    expect(initialPostStatus({ trustBand: "NEW" }, 2)).toBe("PENDING");
    expect(initialPostStatus({ trustBand: "NEW" }, 3)).toBe("PUBLISHED");
    expect(initialPostStatus({ trustBand: "MEDIUM" }, 0)).toBe("PUBLISHED");
    expect(initialPostStatus({ trustBand: "HIGH" }, 0)).toBe("PUBLISHED");
    // Photo posts and reels: no approval queue for new accounts, LOW trust still waits.
    expect(initialSocialPostStatus({ trustBand: "NEW" })).toBe("PUBLISHED");
    expect(initialSocialPostStatus({ trustBand: "LOW" })).toBe("PENDING");
  });
});

describe("Sprint 1: DSA notice links", () => {
  const app = "https://reviewplatform.example";
  it("accepts only this site and resolves post links", () => {
    expect(resolveNoticeUrl("https://reviewplatform.example/p/abc123", app)).toEqual({ targetUrl: "https://reviewplatform.example/p/abc123", postId: "abc123" });
    expect(resolveNoticeUrl("/products/x?y=1", app)).toEqual({ targetUrl: "https://reviewplatform.example/products/x?y=1", postId: null });
    expect(() => resolveNoticeUrl("https://evil.example/p/abc", app)).toThrow(HttpError);
  });
  it("requires an explanation and the good-faith statement", () => {
    const ok = { url: "https://x.example/p/a", reason: "ILLEGAL_CONTENT", explanation: "This post shows my home address and phone.", goodFaith: true };
    expect(noticeInput.parse(ok).goodFaith).toBe(true);
    expect(() => noticeInput.parse({ ...ok, goodFaith: false })).toThrow();
    expect(() => noticeInput.parse({ ...ok, explanation: "bad" })).toThrow();
  });
});

describe("Sprint 1: reports hide content after enough weight", () => {
  function fakeDb(openWeight: number) {
    const hidden: string[] = [];
    const audits: string[] = [];
    const db = {
      socialPost: {
        findFirst: vi.fn(async () => ({ id: "p1", authorId: "author" })),
        updateMany: vi.fn(async () => { hidden.push("p1"); return { count: 1 }; }),
      },
      socialPostComment: { findFirst: vi.fn(), updateMany: vi.fn() },
      user: { findUnique: vi.fn(async () => ({ emailVerifiedAt: NOW, createdAt: new Date("2025-01-01"), status: "ACTIVE" })) },
      socialReport: {
        findFirst: vi.fn(async () => null),
        create: vi.fn(async () => ({})),
        aggregate: vi.fn(async () => ({ _sum: { weight: openWeight } })),
      },
      auditLog: { create: vi.fn(async (a: { data: { action: string } }) => { audits.push(a.data.action); return {}; }) },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    };
    return { db, hidden, audits };
  }
  it("below the threshold the post stays live", async () => {
    const { db, hidden } = fakeDb(AUTO_HIDE_WEIGHT - 1);
    await createSocialReport(db as never, "reporter", { postId: "p1" }, { reason: "SPAM" });
    expect(hidden).toEqual([]);
  });
  it("at the threshold the post is hidden for a moderator and audited", async () => {
    const { db, hidden, audits } = fakeDb(AUTO_HIDE_WEIGHT);
    await createSocialReport(db as never, "reporter", { postId: "p1" }, { reason: "SPAM" });
    expect(hidden).toEqual(["p1"]);
    expect(audits).toContain("post.auto_hidden");
  });
  it("you cannot report your own post", async () => {
    const { db } = fakeDb(0);
    await expect(createSocialReport(db as never, "author", { postId: "p1" }, { reason: "SPAM" })).rejects.toMatchObject({ code: "SELF_REPORT" });
  });
});

describe("Sprint 1: signed one-time review invitations", () => {
  beforeEach(() => vi.stubEnv("AUTH_SECRET", "s".repeat(40)));
  afterEach(() => vi.unstubAllEnvs());
  it("a genuine token for this product verifies; other products, tampering and expiry do not", () => {
    const token = createInviteToken("prod1", NOW);
    const nonce = verifyInviteToken(token, "prod1", NOW);
    expect(nonce).toMatch(/^[a-f0-9]{24}$/);
    expect(verifyInviteToken(token, "prod2", NOW)).toBeNull();
    expect(verifyInviteToken(`${token.slice(0, -2)}xx`, "prod1", NOW)).toBeNull();
    expect(verifyInviteToken(token, "prod1", new Date(NOW.getTime() + INVITE_TTL_MS + 1))).toBeNull();
    expect(verifyInviteToken("1", "prod1", NOW)).toBeNull();
    expect(verifyInviteToken(undefined, "prod1", NOW)).toBeNull();
  });
});

describe("Sprint 1: Google sign-in", () => {
  it("accepts only Google-verified emails", () => {
    expect(verifiedGoogleEmail({ email: "A@Gmail.com", email_verified: true })).toBe("a@gmail.com");
    expect(verifiedGoogleEmail({ email: "a@gmail.com", email_verified: false })).toBeNull();
    expect(verifiedGoogleEmail({ email_verified: true })).toBeNull();
  });
  it("makes a valid, free handle", async () => {
    const taken = new Set(["ali_khan"]);
    const db = { user: { findUnique: vi.fn(async (a: { where: { handle: string } }) => (taken.has(a.where.handle) ? { id: "x" } : null)) } };
    expect(await freeHandle(db as never, "jo@x.io")).toBe("user_jo");
    const h = await freeHandle(db as never, "Ali.Khan@x.io");
    expect(h).toMatch(/^ali_khan_[a-f0-9]{6}$/);
  });
  it("T-02: an unverified account with the same email is taken over cleanly (password removed, tokens invalidated)", async () => {
    const calls: { update?: unknown; tokens?: unknown } = {};
    const db = {
      user: {
        findUnique: vi.fn(async () => ({ id: "u1", status: "ACTIVE", emailVerifiedAt: null })),
        update: vi.fn(async (a: unknown) => { calls.update = a; return { id: "u1", emailVerifiedAt: NOW }; }),
        create: vi.fn(),
      },
      emailVerificationToken: { updateMany: vi.fn(async (a: unknown) => { calls.tokens = a; return {}; }) },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    };
    const r = await resolveGoogleUser(db as never, { email: "v@x.io", email_verified: true }, NOW);
    expect(r).toEqual({ id: "u1", sessionVersion: NOW.getTime() });
    expect(calls.update).toMatchObject({ data: { emailVerifiedAt: NOW, passwordHash: null } });
    expect(calls.tokens).toMatchObject({ data: { invalidatedAt: NOW } });
  });
  it("a suspended account cannot sign in with Google", async () => {
    const db = { user: { findUnique: vi.fn(async () => ({ id: "u1", status: "SUSPENDED", emailVerifiedAt: NOW })) } };
    expect(await resolveGoogleUser(db as never, { email: "v@x.io", email_verified: true }, NOW)).toBeNull();
  });
});

describe("Sprint 1: Turnstile bot check", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("is off without keys", async () => {
    await expect(verifyTurnstile(undefined, null)).resolves.toBeUndefined();
  });
  it("with keys: a missing token or a rejected one fails, a good one passes", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    await expect(verifyTurnstile(undefined, null)).rejects.toMatchObject({ code: "captcha_failed" });
    const ok = vi.fn(async () => new Response(JSON.stringify({ success: true })));
    const bad = vi.fn(async () => new Response(JSON.stringify({ success: false })));
    await expect(verifyTurnstile("x".repeat(20), "1.2.3.4", ok as never)).resolves.toBeUndefined();
    await expect(verifyTurnstile("x".repeat(20), "1.2.3.4", bad as never)).rejects.toMatchObject({ code: "captcha_failed" });
  });
});

describe("Sprint 1: sign-up needs the Terms and age confirmation", () => {
  it("refuses a registration without acceptTerms", () => {
    const base = { email: "a@b.co", password: "x".repeat(12), handle: "abc", displayName: "A" };
    expect(() => registerInput.parse(base)).toThrow();
    expect(registerInput.parse({ ...base, acceptTerms: true }).acceptTerms).toBe(true);
  });
});
