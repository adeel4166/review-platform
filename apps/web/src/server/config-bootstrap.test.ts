import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MODERATION_CONFIG_VERSION, type Clock } from "@rp/core";
import { bootstrapModerationConfig, moderationConfigState } from "./approvals";

/* eslint-disable @typescript-eslint/no-explicit-any */
function fakeDb(o: { active?: boolean; retired?: number; admins?: string[] }) {
  const upsert = vi.fn<(a: unknown) => Promise<unknown>>(async () => ({}));
  const auditCreate = vi.fn<(a: unknown) => Promise<unknown>>(async () => ({}));
  const tx = {
    moderationConfig: {
      findFirst: async () => (o.active ? { id: "c1", version: "v-old" } : null),
      count: async () => o.retired ?? 0,
      upsert,
    },
    userRole: { findMany: async () => (o.admins ?? ["a1"]).map((userId) => ({ userId })) },
    auditLog: { create: auditCreate },
  };
  return { db: { $transaction: (fn: (t: any) => Promise<unknown>) => fn(tx) } as any, upsert, auditCreate };
}
const clock: Clock = { now: () => new Date("2026-12-11T10:00:00Z") };
const admin = { id: "a1", roles: ["ADMIN"] as const, stepUpAt: clock.now().getTime() };

describe("moderation config bootstrap (QA C1/C2)", () => {
  it("the only admin activates the default config, audited", async () => {
    const f = fakeDb({});
    await expect(bootstrapModerationConfig(f.db, admin as any, clock)).resolves.toEqual({ version: DEFAULT_MODERATION_CONFIG_VERSION, status: "ACTIVE" });
    const arg = f.upsert.mock.calls[0]![0] as { create: { status: string; checksum: string } };
    expect(arg.create.status).toBe("ACTIVE");
    expect(arg.create.checksum).toMatch(/^[0-9a-f]{64}$/);
    expect((f.auditCreate.mock.calls[0]![0] as { data: { action: string } }).data.action).toBe("config.bootstrap");
  });
  it("needs a fresh step-up", async () => {
    await expect(bootstrapModerationConfig(fakeDb({}).db, { ...admin, stepUpAt: null } as any, clock)).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
  });
  it("refuses when a config is active, was ever active, or a second admin exists", async () => {
    await expect(bootstrapModerationConfig(fakeDb({ active: true }).db, admin as any, clock)).rejects.toMatchObject({ code: "config_active" });
    await expect(bootstrapModerationConfig(fakeDb({ retired: 1 }).db, admin as any, clock)).rejects.toMatchObject({ code: "bootstrap_closed" });
    await expect(bootstrapModerationConfig(fakeDb({ admins: ["a1", "a2", "a2"] }).db, admin as any, clock)).rejects.toMatchObject({ code: "second_admin_available" });
  });
  it("moderators cannot bootstrap", async () => {
    await expect(bootstrapModerationConfig(fakeDb({}).db, { ...admin, roles: ["MODERATOR"] } as any, clock)).rejects.toMatchObject({ code: "forbidden" });
  });
  it("reports the state for the banner", async () => {
    expect(await moderationConfigState(fakeDb({}).db)).toEqual({ activeVersion: null, everActivated: false, admins: 1, canBootstrap: true });
    expect((await moderationConfigState(fakeDb({ active: true }).db)).activeVersion).toBe("v-old");
  });
});
