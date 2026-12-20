import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: async () => null }));
vi.mock("@/server/db", () => ({ db: {} }));

import { dailyCounts } from "./dashboard";

const at = (s: string) => ({ createdAt: new Date(s) });

describe("dailyCounts", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  it("returns one bucket per day, oldest first, with empty days at 0", () => {
    const out = dailyCounts([at("2026-12-20T01:00:00Z"), at("2026-12-20T23:00:00Z"), at("2026-12-18T05:00:00Z")], now, 3);
    expect(out).toEqual([{ day: "2026-12-18", count: 1 }, { day: "2026-12-19", count: 0 }, { day: "2026-12-20", count: 2 }]);
  });
  it("ignores rows outside the window", () => {
    expect(dailyCounts([at("2026-11-01T00:00:00Z")], now).reduce((s, d) => s + d.count, 0)).toBe(0);
    expect(dailyCounts([], now)).toHaveLength(14);
  });
});
