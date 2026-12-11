import { describe, expect, it, vi } from "vitest";
import { HttpError } from "./http";
import type { Db } from "./db";
import { completeOnboarding, handleAvailable, onboardingInput } from "./onboarding";

const now = new Date("2026-12-11T00:00:00Z");
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof HttpError ? e.code : String(e)));

function fakeDb(o: { done?: boolean; taken?: boolean; other?: string | null } = {}) {
  return {
    user: {
      findUniqueOrThrow: vi.fn(async () => ({ handle: "ana123", displayName: "Ana", bio: null, avatarKey: null, coverKey: null, profileCompletedAt: o.done ? now : null })),
      findUnique: vi.fn(async () => (o.other === undefined ? null : o.other ? { id: o.other } : null)),
      update: vi.fn<(a: unknown) => Promise<object>>(async () => { if (o.taken) throw Object.assign(new Error("dup"), { code: "P2002" }); return {}; }),
    },
  };
}

describe("onboarding", () => {
  it("input: name required, username normalised and validated", () => {
    expect(onboardingInput.parse({ displayName: " Ana ", handle: "Ana_K" })).toEqual({ displayName: "Ana", handle: "ana_k" });
    expect(() => onboardingInput.parse({ displayName: "", handle: "ana" })).toThrow();
    expect(() => onboardingInput.parse({ displayName: "Ana", handle: "a!" })).toThrow();
  });
  it("username check: reserved and taken are not available; own handle is", async () => {
    expect(await handleAvailable(fakeDb() as unknown as Db, "u1", "admin")).toMatchObject({ valid: false });
    expect(await handleAvailable(fakeDb({ other: "u2" }) as unknown as Db, "u1", "bob")).toMatchObject({ valid: true, available: false });
    expect(await handleAvailable(fakeDb({ other: "u1" }) as unknown as Db, "u1", "ana123")).toMatchObject({ available: true });
  });
  it("finishing saves the fields and marks the setup done without starting the handle limit", async () => {
    const db = fakeDb();
    await completeOnboarding(db as unknown as Db, "u1", { displayName: "Ana K", handle: "anak", bio: "Hi" }, now);
    expect(db.user.update.mock.calls[0]?.[0]).toEqual({ where: { id: "u1" }, data: { displayName: "Ana K", handle: "anak", bio: "Hi", profileCompletedAt: now } });
  });
  it("taken username -> 409; a finished profile cannot change username here", async () => {
    expect(await code(completeOnboarding(fakeDb({ taken: true }) as unknown as Db, "u1", { displayName: "A", handle: "bob" }, now))).toBe("handle_taken");
    expect(await code(completeOnboarding(fakeDb({ done: true }) as unknown as Db, "u1", { displayName: "A", handle: "bob" }, now))).toBe("already_complete");
  });
});
