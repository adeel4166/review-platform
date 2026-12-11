import { z } from "zod";
import { addMs, systemClock } from "@rp/core";
import type { Db } from "../db";
import { DAY_MS } from "./common";
import { csvRow } from "./audit";

export const transparencyQuery = z.object({ days: z.coerce.number().int().refine((d) => [30, 90, 180, 365].includes(d)).catch(90) });

/** Moderation and integrity numbers for a period (DSA Art. 15/24-style report). Counts only, no personal data. */
export async function transparencyReport(db: Db, days: number, now = systemClock.now()) {
  const since = addMs(now, -days * DAY_MS);
  const c = { createdAt: { gte: since } };
  const n = (p: Promise<number>) => p.catch(() => 0);
  const [reviewsIn, reviewsPub, reviewsRej, reviewsRem, proofsOk, proofsBad, postsIn, postsRem, reportsIn, reportsUpheld, socialReportsIn, appealsIn, appealsOver, enforcement, userActions, warnings, labelRevoked] = await Promise.all([
    n(db.review.count({ where: c })),
    n(db.review.count({ where: { ...c, status: "PUBLISHED" } })),
    n(db.review.count({ where: { ...c, status: "REJECTED" } })),
    n(db.review.count({ where: { ...c, status: "REMOVED" } })),
    n(db.purchaseProof.count({ where: { ...c, status: "VERIFIED" } })),
    n(db.purchaseProof.count({ where: { ...c, status: "REJECTED" } })),
    n(db.socialPost.count({ where: c })),
    n(db.socialPost.count({ where: { ...c, status: { in: ["REMOVED", "REJECTED"] } } })),
    n(db.report.count({ where: c })),
    n(db.report.count({ where: { ...c, status: "ACTION_TAKEN" } })),
    n(db.socialReport.count({ where: c })),
    n(db.appeal.count({ where: { submittedAt: { gte: since } } })),
    n(db.appeal.count({ where: { submittedAt: { gte: since }, status: { in: ["OVERTURNED", "PARTIALLY_OVERTURNED"] } } })),
    n(db.enforcementAction.count({ where: c })),
    n(db.auditLog.count({ where: { ...c, action: { in: ["user.status.suspended", "user.status.banned"] } } })),
    n(db.seller.count({ where: { warningText: { not: null } } })),
    n(db.auditLog.count({ where: { ...c, action: { startsWith: "review.verified_label" } } })),
  ]);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  return {
    days, from: since, to: now,
    rows: [
      ["Reviews submitted", reviewsIn], ["Reviews published", reviewsPub], ["Reviews rejected", reviewsRej], ["Reviews removed after publishing", reviewsRem],
      ["Share of reviews blocked or removed (%)", pct(reviewsRej + reviewsRem, reviewsIn)],
      ["Purchase proofs verified", proofsOk], ["Purchase proofs rejected", proofsBad], ["Verified labels revoked", labelRevoked],
      ["Posts and reels submitted", postsIn], ["Posts and reels removed or rejected", postsRem],
      ["Review reports received", reportsIn], ["Review reports upheld", reportsUpheld], ["Post/comment reports received", socialReportsIn],
      ["Appeals received", appealsIn], ["Appeals overturned (fully or partly)", appealsOver], ["Enforcement actions on sellers/users", enforcement],
      ["Accounts suspended or banned", userActions], ["Businesses with an active consumer warning", warnings],
    ] as [string, number][],
  };
}

export function transparencyCsv(r: Awaited<ReturnType<typeof transparencyReport>>) {
  return [csvRow(["metric", "value", "from", "to"]), ...r.rows.map(([k, v]) => csvRow([k, v, r.from, r.to]))].join("\r\n") + "\r\n";
}
