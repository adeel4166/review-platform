import { describe, expect, it } from "vitest";
import {
  DEFAULT_THRESHOLDS, FakeModerationDb, IllegalTransitionError, MODERATION_STATES, MockModerationProvider,
  TRANSITIONS, TransitionConflictError, canTransition, createModerationProvider, decideVerdict,
  transitionCase, type ModerationDb, type ModerationState,
} from "./index";

const asDb = (f: FakeModerationDb) => f as unknown as ModerationDb;
const staff = { type: "STAFF", id: "admin1" } as const;

describe("state machine: every (from,to) pair", () => {
  for (const from of MODERATION_STATES) {
    for (const to of MODERATION_STATES) {
      const ok = (TRANSITIONS[from] as readonly ModerationState[]).includes(to);
      it(`${from} -> ${to} is ${ok ? "allowed" : "rejected"}`, async () => {
        const f = new FakeModerationDb();
        const r = f.addReview({ status: from === "NEEDS_HUMAN" ? "HIDDEN" : "PENDING" });
        const c = f.addCase(r.id as string, from);
        const actor = from === "NEEDS_HUMAN" ? staff : ({ type: "SYSTEM" } as const);
        const p = transitionCase(asDb(f), { caseId: c.id, to, actor });
        if (ok) {
          await expect(p).resolves.toMatchObject({ state: to });
          expect(f.audit).toHaveLength(1);
        } else {
          await expect(p).rejects.toBeInstanceOf(IllegalTransitionError);
          expect(f.audit).toHaveLength(0);
          expect(c.state).toBe(from);
        }
        expect(canTransition(from, to)).toBe(ok);
      });
    }
  }
});

describe("transitionCase side effects", () => {
  it("staff cannot decide a case still in AI_REVIEW", async () => {
    const f = new FakeModerationDb();
    const c = f.addCase(f.addReview().id as string, "AI_REVIEW");
    await expect(transitionCase(asDb(f), { caseId: c.id, to: "APPROVED", actor: staff })).rejects.toBeInstanceOf(IllegalTransitionError);
  });
  it("approve publishes the review and audits the actor", async () => {
    const f = new FakeModerationDb();
    const r = f.addReview({ status: "HIDDEN" });
    const c = f.addCase(r.id as string, "NEEDS_HUMAN");
    await transitionCase(asDb(f), { caseId: c.id, to: "APPROVED", actor: staff, reason: "ok" });
    expect(r.status).toBe("PUBLISHED");
    expect(r.publishedVersion).toBe(1);
    expect(f.revisions[0]!.status).toBe("APPROVED");
    expect(f.audit[0]).toMatchObject({ actorType: "STAFF", actorId: "admin1", action: "review.approve", entityId: r.id });
    expect(c as object).toMatchObject({ decidedById: "admin1" });
  });
  it("reject keeps the review unpublished and stores the reason", async () => {
    const f = new FakeModerationDb();
    const r = f.addReview({ status: "HIDDEN" });
    const c = f.addCase(r.id as string, "NEEDS_HUMAN");
    await transitionCase(asDb(f), { caseId: c.id, to: "REJECTED", actor: staff, reason: "spam" });
    expect(r.status).toBe("REJECTED");
    expect(r.publishedAt).toBeNull();
    expect((c as Record<string, unknown>).decisionReason).toBe("spam");
  });
  it("a staff decision on an AI hold (M6 HOLD lane) resolves the case and frees its open key", async () => {
    const f = new FakeModerationDb();
    const r = f.addReview({ status: "HIDDEN" });
    const c = Object.assign(f.addCase(r.id as string, "NEEDS_HUMAN"), { lane: "HOLD", status: "OPEN", openKey: "HOLD:R:r1" });
    await transitionCase(asDb(f), { caseId: c.id, to: "APPROVED", actor: staff });
    expect(r.status).toBe("PUBLISHED");
    expect(c).toMatchObject({ state: "APPROVED", status: "RESOLVED", openKey: null, outcome: "APPROVE" });
    expect((c as Record<string, unknown>).resolvedAt).toBeInstanceOf(Date);
    expect((c as Record<string, unknown>).appealableUntil).toBeUndefined();
    expect(f.decisions.at(-1)).toMatchObject({ caseId: c.id, transition: "T5", source: "HUMAN", moderatorId: "admin1", outcome: "APPROVE", contentVersion: 1 });
  });
  it("a staff rejection of an AI hold opens the appeal window and records a human decision", async () => {
    const f = new FakeModerationDb();
    const r = f.addReview({ status: "HIDDEN" });
    const c = Object.assign(f.addCase(r.id as string, "NEEDS_HUMAN"), { lane: "HOLD", status: "OPEN" });
    f.decisions.push({ caseId: c.id, transition: "T4", source: "AI", policyVersion: "v9", configVersion: "cfg-9" });
    await transitionCase(asDb(f), { caseId: c.id, to: "REJECTED", actor: staff, reason: "spam" });
    expect(r.status).toBe("REJECTED");
    const until = (c as Record<string, unknown>).appealableUntil as Date;
    expect(until.getTime() - Date.now()).toBeGreaterThan(29 * 86_400_000);
    expect(f.decisions.at(-1)).toMatchObject({ transition: "T6", source: "HUMAN", outcome: "REMOVE", policyVersion: "v9", configVersion: "cfg-9" });
  });
  it("a staff decision on a case outside the HOLD lane leaves the workflow status alone", async () => {
    const f = new FakeModerationDb();
    const c = Object.assign(f.addCase(f.addReview({ status: "HIDDEN" }).id as string, "NEEDS_HUMAN"), { status: "OPEN" });
    await transitionCase(asDb(f), { caseId: c.id, to: "REJECTED", actor: staff });
    expect(c).toMatchObject({ state: "REJECTED", status: "OPEN" });
    expect(f.decisions).toHaveLength(0);
  });
  it("loses cleanly to a concurrent writer and rolls back", async () => {
    const f = new FakeModerationDb();
    const r = f.addReview({ status: "HIDDEN" });
    const c = f.addCase(r.id as string, "NEEDS_HUMAN");
    f.beforeCaseUpdate = () => { c.state = "REJECTED"; };
    await expect(transitionCase(asDb(f), { caseId: c.id, to: "APPROVED", actor: staff })).rejects.toBeInstanceOf(TransitionConflictError);
    expect(r.status).toBe("HIDDEN");
    expect(f.audit).toHaveLength(0);
  });
  it("a stale case version cannot change a newer review revision", async () => {
    const f = new FakeModerationDb();
    const r = f.addReview({ status: "PENDING", currentVersion: 2 });
    const c = f.addCase(r.id as string, "NEEDS_HUMAN", 1);
    await expect(transitionCase(asDb(f), { caseId: c.id, to: "APPROVED", actor: staff })).rejects.toBeInstanceOf(TransitionConflictError);
    expect(r.status).toBe("PENDING");
  });
});

describe("verdicts and providers", () => {
  const t = DEFAULT_THRESHOLDS;
  it("maps score/confidence to verdicts", () => {
    expect(decideVerdict({ score: 0.05, confidence: 0.9, reasons: [] }, t)).toBe("APPROVED");
    expect(decideVerdict({ score: 0.95, confidence: 0.9, reasons: [] }, t)).toBe("REJECTED");
    expect(decideVerdict({ score: 0.5, confidence: 0.9, reasons: [] }, t)).toBe("NEEDS_HUMAN");
    expect(decideVerdict({ score: 0.01, confidence: 0.3, reasons: [] }, t)).toBe("NEEDS_HUMAN"); // low confidence
    expect(decideVerdict({ score: NaN, confidence: 1, reasons: [] }, t)).toBe("NEEDS_HUMAN"); // malformed
  });
  it("mock provider is deterministic; factory rejects unknown providers", async () => {
    const m = new MockModerationProvider();
    expect((await m.assess({ title: "ok", body: "a perfectly normal review body", rating: 4 })).score).toBeLessThan(0.2);
    expect((await m.assess({ title: "scam", body: "total fraud", rating: 1 })).score).toBeGreaterThan(0.8);
    expect(createModerationProvider({}).name).toBe("mock");
    expect(() => createModerationProvider({ MODERATION_PROVIDER: "acme" })).toThrow();
  });
});

