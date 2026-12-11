import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { announcementText, createFcmSender, pushText, sweepPush, PUSH_MAX_AGE_MS, type PushMessage, type PushResult } from "./push";

type N = { id: string; recipientId: string; type: string; entityType: string | null; entityId: string | null; createdAt: Date; pushedAt: Date | null };

type Where = { id?: string; pushedAt?: Date | null; createdAt?: { lt: Date }; userId?: string; type?: string; token?: string };
type Args = { where: Where; data?: { pushedAt: Date } };

function fakeDb(notes: N[], tokens: { userId: string; token: string; locale: string | null }[], off: { userId: string; type: string }[] = []) {
  const match = (n: N, w: Where) =>
    (w.id === undefined || n.id === w.id) && (w.pushedAt !== null || n.pushedAt === null) && (!w.createdAt || n.createdAt < w.createdAt.lt);
  return {
    notification: {
      updateMany: vi.fn(async (a: Args) => { let count = 0; for (const n of notes) if (match(n, a.where)) { n.pushedAt = a.data?.pushedAt ?? null; count++; } return { count }; }),
      findMany: vi.fn(async () => notes.filter((n) => n.pushedAt === null).map((n) => ({ ...n }))),
    },
    notificationPreference: { findFirst: vi.fn(async (a: Args) => off.find((o) => o.userId === a.where.userId && o.type === a.where.type) ?? null) },
    devicePushToken: {
      findMany: vi.fn(async (a: Args) => tokens.filter((t) => t.userId === a.where.userId)),
      deleteMany: vi.fn(async (a: Args) => { const i = tokens.findIndex((t) => t.token === a.where.token); if (i >= 0) tokens.splice(i, 1); return { count: i >= 0 ? 1 : 0 }; }),
    },
  };
}

const now = new Date("2026-12-10T12:00:00Z");
const note = (id: string, over: Partial<N> = {}): N => ({ id, recipientId: "u1", type: "POST_LIKED", entityType: "Post", entityId: "p1", createdAt: now, pushedAt: null, ...over });

describe("push", () => {
  it("localises text with a safe fallback", () => {
    expect(pushText("POST_LIKED", "en").title).toBe("New like");
    expect(pushText("POST_LIKED", "ur-PK").title).toBe("نیا لائک");
    expect(pushText("CLAIM_VERIFIED", "fr").body).toBe("You have a new notification.");
  });

  it("pushes fresh rows once per token, skips stale and muted ones, drops dead tokens", async () => {
    const notes = [
      note("a"),
      note("old", { createdAt: new Date(now.getTime() - PUSH_MAX_AGE_MS - 1) }),
      note("muted", { recipientId: "u2", type: "NEW_FOLLOWER" }),
    ];
    const tokens = [{ userId: "u1", token: "t1", locale: "ur" }, { userId: "u1", token: "dead", locale: null }, { userId: "u2", token: "t2", locale: null }];
    const db = fakeDb(notes, tokens, [{ userId: "u2", type: "NEW_FOLLOWER" }]);
    const sent: PushMessage[] = [];
    const sender = { send: vi.fn(async (m: PushMessage): Promise<PushResult> => { sent.push(m); return m.token === "dead" ? "INVALID_TOKEN" : "SENT"; }) };

    expect(await sweepPush(db, sender, now)).toEqual({ sent: 1, skipped: 1, removedTokens: 1 });
    expect(sent.map((m) => m.token)).toEqual(["t1", "dead"]);
    expect(sent[0]).toMatchObject({ title: "نیا لائک", data: { notificationId: "a", type: "POST_LIKED", entityType: "Post", entityId: "p1" } });
    expect(tokens.map((t) => t.token)).toEqual(["t1", "t2"]);
    expect(notes.every((n) => n.pushedAt)).toBe(true);

    expect(await sweepPush(db, sender, now)).toEqual({ sent: 0, skipped: 0, removedTokens: 0 });
  });

  it("FCM sender: off without env; signs a JWT, caches the token, maps UNREGISTERED", async () => {
    expect(createFcmSender({})).toBeNull();
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const calls: string[] = [];
    const fetchFn = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes("oauth2")) return { ok: true, status: 200, json: async () => ({ access_token: "at", expires_in: 3600 }) };
      return calls.filter((c) => c.includes("fcm")).length === 1
        ? { ok: true, status: 200, json: async () => ({}) }
        : { ok: false, status: 404, json: async () => ({ error: { details: [{ errorCode: "UNREGISTERED" }] } }) };
    });
    const s = createFcmSender({ FCM_PROJECT_ID: "p", FCM_CLIENT_EMAIL: "svc@p.iam", FCM_PRIVATE_KEY: pem.replace(/\n/g, "\\n") }, fetchFn, () => 0)!;
    const m = { token: "t", title: "x", body: "y", data: {} };
    expect(await s.send(m)).toBe("SENT");
    expect(await s.send(m)).toBe("INVALID_TOKEN");
    expect(calls.filter((c) => c.includes("oauth2"))).toHaveLength(1);
    expect(calls[1]).toBe("https://fcm.googleapis.com/v1/projects/p/messages:send");
  });
});

describe("admin announcements", () => {
  it("push the admin's own title and body; other types use the fixed texts", () => {
    expect(announcementText({ type: "SYSTEM_ANNOUNCEMENT", data: { title: "Maintenance", body: "Tonight 1-2 UTC" } })).toEqual({ title: "Maintenance", body: "Tonight 1-2 UTC" });
    expect(announcementText({ type: "SYSTEM_ANNOUNCEMENT", data: null })).toBeNull();
    expect(announcementText({ type: "NEW_FOLLOWER", data: { title: "x" } })).toBeNull();
  });
});
