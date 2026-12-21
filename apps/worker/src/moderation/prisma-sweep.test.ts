import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MODERATION_CONFIG_RAW } from "@rp/core";
import { FakeClock } from "@rp/core/testing";
import { makeFakeDb } from "../test-fake-db";
import { oncePerDay, prismaSweepPort, runModerationSweep, startModerationSweep } from "./prisma-sweep";
import type { SweepReport } from "./sweep";

const TABLES = ["moderationConfig", "moderationCase", "moderationDecision", "review", "sellerReply", "sellerMember", "mediaAsset", "appeal", "staffApprovalRequest", "auditLog", "outboxEvent"];
const HOUR = 3_600_000;

function setup() {
  const clock = new FakeClock();
  const { db, t } = makeFakeDb(TABLES);
  t.moderationConfig!.push({ id: "cfg1", status: "ACTIVE", config: structuredClone(DEFAULT_MODERATION_CONFIG_RAW) });
  /** A review in an AI hold, as T4 leaves it: review HIDDEN, case OPEN in lane HOLD, legacy state NEEDS_HUMAN. */
  const held = (id: string, holdExpiresAt: Date, extra: Record<string, unknown> = {}) => {
    t.review!.push({ id: `r-${id}`, status: "HIDDEN", currentVersion: 1, authorId: "author1" });
    t.moderationCase!.push({ id, reviewId: `r-${id}`, sellerReplyId: null, mediaAssetId: null, version: 1, trigger: "SUBMISSION", state: "NEEDS_HUMAN", status: "OPEN", lane: "HOLD", holdExpiresAt, postReviewDueAt: null, postReviewBreachedAt: null, slaDueAt: null, priority: 0, openKey: `HOLD:R:r-${id}`, legalHold: false, createdAt: new Date(clock.now().getTime() - 8 * 24 * HOUR), ...extra });
  };
  return { clock, db, t, held };
}

describe("moderation sweep over the database (worker wiring)", () => {
  it("an expired AI hold takes the timeout path: review rejected, case resolved HOLD_EXPIRED, appeal window open, no strike", async () => {
    const s = setup();
    s.held("c1", new Date(s.clock.now().getTime() - 60_000));
    const r = await runModerationSweep(s.db, s.clock);
    expect(r.holdExpired).toBe(1);
    expect(s.t.review!.find((x) => x.id === "r-c1")!.status).toBe("REJECTED");
    const c = s.t.moderationCase!.find((x) => x.id === "c1")!;
    expect(c).toMatchObject({ status: "RESOLVED", resolutionCode: "HOLD_EXPIRED", openKey: null, state: "REJECTED" });
    expect((c.appealableUntil as Date).getTime()).toBe(s.clock.now().getTime() + 30 * 24 * HOUR);
    expect(s.t.moderationDecision!.at(-1)).toMatchObject({ caseId: "c1", source: "RULE", outcome: "REMOVE", reasonCode: "HOLD_EXPIRED" });
    expect(s.t.outboxEvent!.some((o) => o.type === "moderation.strike_requested")).toBe(false);
    expect((await runModerationSweep(s.db, s.clock)).holdExpired).toBe(0); // idempotent
  });

  it("leaves holds that have not expired and cases staff already decided on the legacy path", async () => {
    const s = setup();
    s.held("future", new Date(s.clock.now().getTime() + 72 * HOUR));
    s.held("decided", new Date(s.clock.now().getTime() - HOUR), { state: "APPROVED" });
    const r = await runModerationSweep(s.db, s.clock);
    expect(r.holdExpired).toBe(0);
    expect(s.t.moderationCase!.map((c) => c.status)).toEqual(["OPEN", "OPEN"]);
    expect(s.t.review!.map((x) => x.status)).toEqual(["HIDDEN", "HIDDEN"]);
  });

  it("one case that fails does not stop the others; it is reported", async () => {
    const s = setup();
    s.held("bad", new Date(s.clock.now().getTime() - 60_000));
    s.held("good", new Date(s.clock.now().getTime() - 60_000));
    const review = (s.db as unknown as { review: { findUnique: (a: unknown) => Promise<unknown> } }).review;
    const findUnique = review.findUnique;
    review.findUnique = async (a: unknown) => { if ((a as { where: { id: string } }).where.id === "r-bad") throw new Error("db down"); return findUnique(a); };
    const alerts: string[] = [];
    const r = await runModerationSweep(s.db, s.clock, (k) => void alerts.push(k));
    expect(r.holdExpired).toBe(1);
    expect(s.t.moderationCase!.find((c) => c.id === "good")!.status).toBe("RESOLVED");
    expect(alerts).toEqual(["moderation_sweep_case_failed"]);
  });

  it("port maps cases (kind, pending media, target status) and skips media-only cases", async () => {
    const s = setup();
    s.held("c1", new Date(s.clock.now().getTime() + HOUR), { trigger: "EDIT" });
    s.t.mediaAsset!.push({ id: "m1", reviewId: "r-c1", status: "PROCESSING" });
    s.t.moderationCase!.push({ id: "m-only", reviewId: null, sellerReplyId: null, mediaAssetId: "m1", status: "OPEN", state: "PENDING", lane: null });
    const rows = await prismaSweepPort(s.db).openCases(200);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ caseId: "c1", target: { type: "REVIEW", id: "r-c1" }, kind: "REVISION", lane: "HOLD", hasPendingMedia: true, targetStatus: "HIDDEN" });
  });

  it("appeals: only not-yet-bumped active appeals are fetched; a decided appeal or resolved case is never bumped", async () => {
    const s = setup();
    const due = new Date(s.clock.now().getTime() - HOUR);
    s.t.appeal!.push({ id: "old", status: "IN_REVIEW", priority: 1000, slaDueAt: due }, { id: "new", status: "SUBMITTED", priority: 0, slaDueAt: due }, { id: "done", status: "UPHELD", priority: 0, slaDueAt: due });
    const port = prismaSweepPort(s.db);
    expect((await port.openAppeals(200)).map((a) => a.id)).toEqual(["new"]);
    expect(await port.bumpAppealOnce("done", 1000)).toBe(false);
    s.held("c1", new Date(s.clock.now().getTime() + HOUR), { status: "RESOLVED" });
    expect(await port.bumpOnce("c1", 1000)).toBe(false);
    expect(await port.markPostReviewBreached("c1", s.clock.now())).toBe(false);
  });

  it("expires pending four-eyes approvals and frees their open key", async () => {
    const s = setup();
    s.t.staffApprovalRequest!.push({ id: "a1", status: "PENDING", openKey: "role:u1:ADMIN", expiresAt: new Date(s.clock.now().getTime() - 1) }, { id: "a2", status: "PENDING", openKey: "role:u2:ADMIN", expiresAt: new Date(s.clock.now().getTime() + HOUR) });
    expect(await prismaSweepPort(s.db).expirePendingApprovals(s.clock.now())).toBe(1);
    expect(s.t.staffApprovalRequest!.map((a) => [a.status, a.openKey])).toEqual([["EXPIRED", null], ["PENDING", "role:u2:ADMIN"]]);
  });
});

describe("startModerationSweep timer", () => {
  const empty: SweepReport = { aiPending: 0, holdExpired: 0, holdReminded: 0, postReviewBreached: 0, postReviewLapsed: 0, reportedOverSla: 0, appealSla: 0, deferredStrikes: 0, approvalsExpired: 0 };
  it("runs on the interval, never overlaps, logs only passes that did something, and survives errors", async () => {
    vi.useFakeTimers();
    try {
      let release!: () => void;
      const run = vi.fn<() => Promise<SweepReport>>()
        .mockImplementationOnce(() => new Promise((res) => { release = () => res({ ...empty, holdExpired: 2 }); }))
        .mockRejectedValueOnce(new Error("no_active_moderation_config"))
        .mockResolvedValue(empty);
      const lines: Record<string, unknown>[] = [];
      const sweep = startModerationSweep(run, 1000, (l) => void lines.push(l));
      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(1000); // first pass still running: skipped
      expect(run).toHaveBeenCalledTimes(1);
      release();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(1000); // error pass
      await vi.advanceTimersByTimeAsync(1000); // empty pass: no log
      sweep.stop();
      await vi.advanceTimersByTimeAsync(5000);
      expect(run).toHaveBeenCalledTimes(3);
      expect(lines).toEqual([{ msg: "maintenance.moderation-sweep", ...empty, holdExpired: 2 }, expect.objectContaining({ msg: "maintenance.moderation-sweep.error", err: "no_active_moderation_config", stack: expect.stringContaining("no_active_moderation_config") })]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("oncePerDay alert filter", () => {
  it("passes each kind and case once per day, again the next day", () => {
    const clock = new FakeClock();
    const sent: string[] = [];
    const alert = oncePerDay(clock, (k, d) => void sent.push(`${k}:${String(d.caseId)}`));
    alert("reported_over_sla", { caseId: "c1" });
    alert("reported_over_sla", { caseId: "c1" });
    alert("reported_over_sla", { caseId: "c2" });
    clock.advance(24 * HOUR);
    alert("reported_over_sla", { caseId: "c1" });
    expect(sent).toEqual(["reported_over_sla:c1", "reported_over_sla:c2", "reported_over_sla:c1"]);
  });
});
