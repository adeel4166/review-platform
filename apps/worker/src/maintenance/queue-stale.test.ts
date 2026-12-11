import { describe, expect, it } from "vitest";
import { isStaleCheckTime, staleQueues, staleSummary, type QueueAge } from "./queue-stale";

const q = (key: string, count: number, oldestHours: number | null): QueueAge => ({ key, label: key, count, oldestHours });

describe("stale queue alert (QA C4)", () => {
  it("keeps only queues waiting a day or more", () => {
    const stale = staleQueues([q("posts", 2, 240), q("reviews", 3, 5), q("proofs", 0, null), q("appeals", 1, 24)]);
    expect(stale.map((s) => s.key)).toEqual(["posts", "appeals"]);
  });
  it("summarises counts and ages without content", () => {
    expect(staleSummary([q("posts", 2, 240), q("appeals", 1, 30)])).toBe("posts: 2 waiting, oldest 10d; appeals: 1 waiting, oldest 30h");
  });
  it("runs once a day at 09:00 UTC", () => {
    expect(isStaleCheckTime(new Date("2026-12-11T09:00:20Z"))).toBe(true);
    expect(isStaleCheckTime(new Date("2026-12-11T09:01:00Z"))).toBe(false);
  });
});
