import { describe, expect, it, vi } from "vitest";
import { deviceInput, MAX_DEVICES, registerDevice, unregisterDevice } from "./devices";

type Row = { id: string; userId: string; token: string; lastSeenAt: Date };

function fakeDb(rows: Row[] = []) {
  const db = {
    devicePushToken: {
      upsert: vi.fn<(a: { where: { token: string }; create: Row; update: Partial<Row> }) => Promise<Row>>(async (a) => {
        const r = rows.find((x) => x.token === a.where.token);
        if (r) { Object.assign(r, a.update); return r; }
        const n = { ...a.create, id: `d${rows.length}` };
        rows.push(n);
        return n;
      }),
      findMany: vi.fn<(a: { where: { userId: string }; skip: number }) => Promise<{ id: string }[]>>(async (a) =>
        rows.filter((r) => r.userId === a.where.userId).sort((x, y) => +y.lastSeenAt - +x.lastSeenAt).slice(a.skip)),
      deleteMany: vi.fn<(a: { where: { id?: { in: string[] }; userId?: string; token?: string } }) => Promise<{ count: number }>>(async (a) => {
        const before = rows.length;
        for (let i = rows.length - 1; i >= 0; i--) {
          const r = rows[i]!;
          const hit = a.where.id ? a.where.id.in.includes(r.id) : r.userId === a.where.userId && r.token === a.where.token;
          if (hit) rows.splice(i, 1);
        }
        return { count: before - rows.length };
      }),
    },
  };
  return { db: db as never, rows };
}

const token = "fcm-token-abcdefghijklmnop:123";

describe("devices", () => {
  it("validates the token and platform", () => {
    expect(deviceInput.safeParse({ token, platform: "android" }).success).toBe(true);
    expect(deviceInput.safeParse({ token: "short", platform: "android" }).success).toBe(false);
    expect(deviceInput.safeParse({ token, platform: "ios" }).success).toBe(false);
    expect(deviceInput.safeParse({ token: `${token} <x>`, platform: "android" }).success).toBe(false);
  });

  it("moves a token to the user who signed in last", async () => {
    const { db, rows } = fakeDb([{ id: "a", userId: "u1", token, lastSeenAt: new Date(0) }]);
    await registerDevice(db, "u2", { token, platform: "android" }, new Date(1));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe("u2");
  });

  it("keeps at most MAX_DEVICES per user", async () => {
    const { db, rows } = fakeDb();
    for (let i = 0; i <= MAX_DEVICES; i++) await registerDevice(db, "u1", { token: `${token}${i}`, platform: "android" }, new Date(i));
    expect(rows).toHaveLength(MAX_DEVICES);
    expect(rows.some((r) => r.token === `${token}0`)).toBe(false);
  });

  it("only removes the caller's own token", async () => {
    const { db, rows } = fakeDb([{ id: "a", userId: "u1", token, lastSeenAt: new Date(0) }]);
    expect(await unregisterDevice(db, "u2", token)).toEqual({ removed: 0 });
    expect(await unregisterDevice(db, "u1", token)).toEqual({ removed: 1 });
    expect(rows).toHaveLength(0);
  });
});
