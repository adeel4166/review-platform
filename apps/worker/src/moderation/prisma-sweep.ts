/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Clock } from "@rp/core";
import { loadActiveConfig, prismaStore, REASON_CODES } from "./prisma-store";
import { runSweep, type SweepCase, type SweepPort, type SweepReport } from "./sweep";

/** Legacy `state` values a staff decision (moderation-service) leaves behind while the M6 `status` can stay OPEN: the sweep keeps away from them. */
const DECIDED_STATES = ["APPROVED", "REJECTED", "SUPERSEDED"];
const PENDING_MEDIA = ["UPLOADING", "PROCESSING"];
const ACTIVE_APPEAL = ["SUBMITTED", "IN_REVIEW"];
/** Same value runSweep passes to bumpAppealOnce. */
const APPEAL_BUMP = 1000;

/**
 * Prisma adapter for `runSweep` (spec §4.3). Plain queries per table (no relation includes) so the fake db in tests runs the same code.
 * Only REVIEW and SELLER_REPLY cases: the engine's store has no MEDIA target yet, and one unsupported target would stop the whole sweep.
 * Cases a staff member already decided on the legacy path (`state` APPROVED/REJECTED/SUPERSEDED) are left alone.
 */
export function prismaSweepPort(db: any): SweepPort {
  return {
    async openCases(limit, afterId) {
      const rows: any[] = await db.moderationCase.findMany({
        where: { status: { not: "RESOLVED" }, state: { notIn: DECIDED_STATES }, OR: [{ reviewId: { not: null } }, { sellerReplyId: { not: null } }], ...(afterId ? { id: { gt: afterId } } : {}) },
        orderBy: { id: "asc" },
        take: limit,
        select: { id: true, reviewId: true, sellerReplyId: true, trigger: true, status: true, lane: true, createdAt: true, holdExpiresAt: true, postReviewDueAt: true, postReviewBreachedAt: true, slaDueAt: true, priority: true, version: true },
      });
      const reviewIds = rows.map((r) => r.reviewId).filter(Boolean) as string[];
      const replyIds = rows.map((r) => r.sellerReplyId).filter(Boolean) as string[];
      const [reviews, replies, media] = await Promise.all([
        reviewIds.length ? db.review.findMany({ where: { id: { in: reviewIds } }, select: { id: true, status: true } }) : [],
        replyIds.length ? db.sellerReply.findMany({ where: { id: { in: replyIds } }, select: { id: true, status: true } }) : [],
        reviewIds.length ? db.mediaAsset.findMany({ where: { reviewId: { in: reviewIds }, status: { in: PENDING_MEDIA } }, select: { reviewId: true } }) : [],
      ]);
      const status = new Map<string, string>([...reviews, ...replies].map((x: any) => [x.id, x.status]));
      const pendingMedia = new Set<string>(media.map((m: any) => m.reviewId));
      // One row out per row in, so runSweep's cursor (last caseId) and short-batch stop stay right. A target is never missing (FK Restrict);
      // if it were, the transition answers not_found and the sweep moves on.
      return rows.map((r): SweepCase => {
        const id = (r.reviewId ?? r.sellerReplyId) as string;
        return {
          caseId: r.id, target: { type: r.reviewId ? "REVIEW" : "SELLER_REPLY", id }, kind: r.trigger === "EDIT" ? "REVISION" : "CONTENT",
          status: r.status, lane: r.lane ?? null, createdAt: r.createdAt, holdExpiresAt: r.holdExpiresAt ?? null, postReviewDueAt: r.postReviewDueAt ?? null,
          postReviewBreachedAt: r.postReviewBreachedAt ?? null, slaDueAt: r.slaDueAt ?? null, priority: r.priority ?? 0,
          hasPendingMedia: !!r.reviewId && pendingMedia.has(r.reviewId), targetStatus: status.get(id) ?? "", contentVersion: r.version,
        };
      });
    },
    async markPostReviewBreached(caseId, now) {
      return (await db.moderationCase.updateMany({ where: { id: caseId, status: { not: "RESOLVED" }, lane: "POST_REVIEW", postReviewBreachedAt: null }, data: { postReviewBreachedAt: now, priority: { increment: 100 } } })).count === 1;
    },
    async bumpOnce(caseId, by) {
      return (await db.moderationCase.updateMany({ where: { id: caseId, status: { not: "RESOLVED" }, priority: { lt: by } }, data: { priority: { increment: by } } })).count === 1;
    },
    // Only appeals not bumped yet: already-bumped overdue ones would otherwise fill every batch and hide newer ones.
    async openAppeals(limit) {
      return db.appeal.findMany({ where: { status: { in: ACTIVE_APPEAL }, priority: { lt: APPEAL_BUMP } }, orderBy: { slaDueAt: "asc" }, take: limit, select: { id: true, slaDueAt: true, priority: true } });
    },
    async bumpAppealOnce(id, by) {
      return (await db.appeal.updateMany({ where: { id, status: { in: ACTIVE_APPEAL }, priority: { lt: by } }, data: { priority: { increment: by } } })).count === 1;
    },
    // Deferred AI strikes have no table yet (the `moderation.strike_requested` WINDOW_CLOSE event goes to the trust queue), so nothing to issue here.
    async closedWindowStrikes() { return []; },
    async issueDeferredStrike() { return false; },
    async expirePendingApprovals(now) {
      return (await db.staffApprovalRequest.updateMany({ where: { status: "PENDING", expiresAt: { lte: now } }, data: { status: "EXPIRED", openKey: null } })).count;
    },
  };
}

/** One `maintenance.moderation-sweep` pass over the database: hold expiry (T7), AI pending guard, post-review lapse, reminders, SLA alerts. */
export async function runModerationSweep(db: any, clock: Clock, alert?: (kind: string, d: Record<string, unknown>) => void): Promise<SweepReport> {
  const config = await loadActiveConfig(db);
  return runSweep({ store: prismaStore(db, clock), port: prismaSweepPort(db), clock, config, reasonCodes: REASON_CODES, ...(alert ? { alert } : {}) });
}

export const MODERATION_SWEEP_INTERVAL_MS = 60_000;

/**
 * Runs the sweep on a timer (core worker group). Passes never overlap inside one process; overlap across replicas is safe because every
 * action is a conditional update. Logs only passes that did something, and any error, without content.
 */
export function startModerationSweep(run: () => Promise<SweepReport>, intervalMs = MODERATION_SWEEP_INTERVAL_MS, log: (line: Record<string, unknown>) => void = (l) => console.log(JSON.stringify(l))): { tick: () => Promise<void>; stop: () => void } {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await run();
      if (Object.values(r).some((n) => n > 0)) log({ msg: "maintenance.moderation-sweep", ...r });
    } catch (e) {
      log({ msg: "maintenance.moderation-sweep.error", err: e instanceof Error ? e.message.slice(0, 200) : "unknown", ...(e instanceof Error && e.stack ? { stack: e.stack.slice(0, 2000) } : {}) });
    } finally {
      busy = false;
    }
  };
  const t = setInterval(() => void tick(), intervalMs);
  return { tick, stop: () => clearInterval(t) };
}

/**
 * Alerts like `reported_over_sla` repeat on every pass while a case stays overdue. This passes each (kind, case/appeal) through once
 * per process and day, so the log shows a breach once instead of every minute. Bounded: the seen set is cleared when the day changes.
 */
export function oncePerDay(clock: Clock, send: (kind: string, d: Record<string, unknown>) => void): (kind: string, d: Record<string, unknown>) => void {
  let day = "";
  const seen = new Set<string>();
  return (kind, d) => {
    const today = clock.now().toISOString().slice(0, 10);
    if (today !== day) { day = today; seen.clear(); }
    const key = `${kind}:${String(d.caseId ?? d.appealId ?? "")}:${String(d.event ?? "")}`;
    if (seen.has(key)) return;
    seen.add(key);
    send(kind, d);
  };
}
