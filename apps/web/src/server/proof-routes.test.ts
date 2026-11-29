import { beforeEach, describe, expect, it, vi } from "vitest";
import { systemClock } from "@rp/core";
import { makeFakeDb } from "./m4-fake-db";
import { listProofQueue, proofFlagWeight } from "./proofs";
import type { Actor } from "./session";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));
vi.mock("./auth", () => ({ auth: mockAuth }));

import { GET as getAdminProofs } from "../app/api/admin/proofs/route";
import { POST as revokeLabelRoute } from "../app/api/admin/reviews/[id]/verified-label/revoke/route";

const NOW = new Date("2026-12-10T12:00:00Z");
const staff = (id = "admin1"): Actor => ({ id, role: "admin", sid: "s1", twoFactor: { enrolled: true, verified: true }, stepUpAt: NOW.getTime() });

describe("F5: Proof queue flag-weight ordering and author prior outcomes", () => {
  it("orders ties in slaDueAt by flag weight descending, and attaches authorPriorOutcomes", async () => {
    const h = makeFakeDb(["purchaseProof"]);
    const sameDue = new Date("2026-12-12T00:00:00Z");
    h.t.purchaseProof!.push(
      { id: "p-low", reviewId: "r1", submittedById: "u1", status: "PENDING", filesReadyAt: NOW, slaDueAt: sameDue, flags: ["AI_SKIPPED"] },
      { id: "p-high", reviewId: "r2", submittedById: "u2", status: "PENDING", filesReadyAt: NOW, slaDueAt: sameDue, flags: ["PRODUCER_EDITOR", "DUPLICATE_FILE"] },
      { id: "p-early", reviewId: "r3", submittedById: "u1", status: "PENDING", filesReadyAt: NOW, slaDueAt: new Date("2026-12-11T00:00:00Z"), flags: [] },
      // Prior outcomes for u1 and u2
      { id: "hist-1", reviewId: "r9", submittedById: "u1", status: "VERIFIED", filesReadyAt: NOW },
      { id: "hist-2", reviewId: "r10", submittedById: "u2", status: "REJECTED", filesReadyAt: NOW },
      { id: "hist-3", reviewId: "r11", submittedById: "u2", status: "REJECTED", filesReadyAt: NOW },
    );
    expect(proofFlagWeight(["PRODUCER_EDITOR", "DUPLICATE_FILE"])).toBeGreaterThan(proofFlagWeight(["AI_SKIPPED"]));
    const res = await listProofQueue(h.db, staff(), 1, 20);
    expect(res.items.map((i) => i.id)).toEqual(["p-early", "p-high", "p-low"]);
    expect(res.items[0]!.authorPriorOutcomes).toEqual({ verified: 1, rejected: 0, expired: 0, withdrawn: 0 });
    expect(res.items[1]!.authorPriorOutcomes).toEqual({ verified: 0, rejected: 2, expired: 0, withdrawn: 0 });
  });
});

describe("F5 & F6: Admin proof queue and label-revoke route guards (2FA, role tier, 10-min step-up)", () => {
  beforeEach(() => { mockAuth.mockReset(); });

  it("GET /api/admin/proofs rejects unauthenticated, non-admin, and admin without verified 2FA", async () => {
    const nowMs = systemClock.now().getTime();
    mockAuth.mockResolvedValueOnce(null);
    expect((await getAdminProofs(new Request("http://localhost/api/admin/proofs"))).status).toBe(401);

    mockAuth.mockResolvedValueOnce({ user: { id: "u1", role: "moderator", sid: "s1", twoFactor: { enrolled: true, verified: true }, stepUpAt: nowMs } });
    expect((await getAdminProofs(new Request("http://localhost/api/admin/proofs"))).status).toBe(403);

    mockAuth.mockResolvedValueOnce({ user: { id: "a1", role: "admin", sid: "s1", twoFactor: { enrolled: true, verified: false }, stepUpAt: nowMs } });
    const no2fa = await getAdminProofs(new Request("http://localhost/api/admin/proofs"));
    expect(no2fa.status).toBe(403);
    expect(await no2fa.json()).toMatchObject({ error: { code: "TWO_FACTOR_REQUIRED" } });
  });

  it("POST /api/admin/reviews/:id/verified-label/revoke enforces admin role, 2FA, and 10-min step-up", async () => {
    const nowMs = systemClock.now().getTime();
    const req = () => new Request("http://localhost/api/admin/reviews/rev1/verified-label/revoke", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ reasonCode: "SUSPECTED_FORGERY", publicReason: "Document could not be verified" }),
    });
    const ctx = { params: Promise.resolve({ id: "rev1" }) };

    // Non-admin rejected
    mockAuth.mockResolvedValueOnce({ user: { id: "u1", role: "user", sid: "s1", twoFactor: { enrolled: true, verified: true }, stepUpAt: nowMs } });
    expect((await revokeLabelRoute(req(), ctx)).status).toBe(403);

    // Admin without 2FA rejected
    mockAuth.mockResolvedValueOnce({ user: { id: "a1", role: "admin", sid: "s1", twoFactor: { enrolled: false, verified: false }, stepUpAt: nowMs } });
    expect((await revokeLabelRoute(req(), ctx)).status).toBe(403);

    // Admin with expired step-up (> 10 min) -> 401 STEP_UP_REQUIRED
    mockAuth.mockResolvedValueOnce({ user: { id: "a1", role: "admin", sid: "s1", twoFactor: { enrolled: true, verified: true }, stepUpAt: nowMs - 11 * 60_000 } });
    const stale = await revokeLabelRoute(req(), ctx);
    expect(stale.status).toBe(401);
    expect(await stale.json()).toMatchObject({ error: { code: "STEP_UP_REQUIRED" } });
  });
});
