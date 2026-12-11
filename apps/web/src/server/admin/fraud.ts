import { addMs, systemClock } from "@rp/core";
import type { Db } from "../db";
import { DAY_MS } from "./common";

/** Thresholds (kept small and explicit so admins can reason about why something is listed). */
export const FRAUD = { ipMinAccounts: 3, burstWindowH: 24, burstMin: 5, newAccountDays: 3, newAccountMinReviews: 3, voteMinVoters: 3, reporterMinReports: 5, reporterBadRate: 0.7 } as const;

const MINI = { id: true, handle: true, displayName: true, status: true, createdAt: true, trustBand: true } as const;

/** Networks (IP hashes) many different accounts signed in from in the last 30 days: sock-puppet / review-farm signal. */
export async function sharedIpClusters(db: Db, now = systemClock.now()) {
  const since = addMs(now, -30 * DAY_MS);
  const rows = await db.userSession.findMany({ where: { ipHash: { not: null }, createdAt: { gte: since } }, distinct: ["ipHash", "userId"], select: { ipHash: true, userId: true }, take: 50_000 });
  const byHash = new Map<string, Set<string>>();
  for (const r of rows) { const s = byHash.get(r.ipHash!) ?? new Set(); s.add(r.userId); byHash.set(r.ipHash!, s); }
  const clusters = [...byHash.entries()].filter(([, s]) => s.size >= FRAUD.ipMinAccounts).sort((a, b) => b[1].size - a[1].size).slice(0, 25);
  const ids = [...new Set(clusters.flatMap(([, s]) => [...s]))];
  const users = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: MINI }) : [];
  const map = new Map(users.map((u) => [u.id, u]));
  return clusters.map(([hash, s]) => ({ network: hash.slice(0, 10), accounts: [...s].flatMap((id) => { const u = map.get(id); return u ? [u] : []; }) }));
}

/** Products that received an unusual number of reviews in the last 24 h, compared with their 30-day daily average. */
export async function reviewBursts(db: Db, now = systemClock.now()) {
  const since = addMs(now, -FRAUD.burstWindowH * 3_600_000);
  const recent = await db.review.groupBy({ by: ["productId"], where: { createdAt: { gte: since } }, _count: { _all: true }, having: { productId: { _count: { gte: FRAUD.burstMin } } } });
  if (!recent.length) return [];
  const ids = recent.map((r) => r.productId);
  const [base, products] = await Promise.all([
    db.review.groupBy({ by: ["productId"], where: { productId: { in: ids }, createdAt: { gte: addMs(now, -30 * DAY_MS), lt: since } }, _count: { _all: true } }),
    db.product.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, name: true, ratingAverage: true } }),
  ]);
  const baseMap = new Map(base.map((b) => [b.productId, b._count._all / 29]));
  const pmap = new Map(products.map((p) => [p.id, p]));
  return recent.map((r) => {
    const avg = baseMap.get(r.productId) ?? 0;
    const p = pmap.get(r.productId);
    return { productId: r.productId, slug: p?.slug ?? "", name: p?.name ?? r.productId, last24h: r._count._all, dailyAvg: Math.round(avg * 10) / 10, factor: avg > 0 ? Math.round((r._count._all / avg) * 10) / 10 : null };
  }).sort((a, b) => b.last24h - a.last24h);
}

/** Products collecting reviews from brand-new accounts (created ≤3 days before reviewing), last 14 days. */
export async function newAccountReviews(db: Db, now = systemClock.now()) {
  const rows = await db.review.findMany({
    where: { createdAt: { gte: addMs(now, -14 * DAY_MS) } },
    select: { productId: true, createdAt: true, rating: true, author: { select: MINI } }, take: 20_000,
  });
  const fresh = rows.filter((r) => r.createdAt.getTime() - r.author.createdAt.getTime() <= FRAUD.newAccountDays * DAY_MS);
  const byProduct = new Map<string, typeof fresh>();
  for (const r of fresh) byProduct.set(r.productId, [...(byProduct.get(r.productId) ?? []), r]);
  const hits = [...byProduct.entries()].filter(([, rs]) => rs.length >= FRAUD.newAccountMinReviews);
  const products = hits.length ? await db.product.findMany({ where: { id: { in: hits.map(([id]) => id) } }, select: { id: true, slug: true, name: true } }) : [];
  const pmap = new Map(products.map((p) => [p.id, p]));
  return hits.map(([id, rs]) => ({
    productId: id, slug: pmap.get(id)?.slug ?? "", name: pmap.get(id)?.name ?? id, reviews: rs.length,
    avgRating: Math.round((rs.reduce((s, r) => s + r.rating, 0) / rs.length) * 10) / 10, authors: rs.map((r) => r.author),
  })).sort((a, b) => b.reviews - a.reviews).slice(0, 25);
}

/** Networks where several accounts cast helpfulness votes (vote-ring signal), last 30 days. */
export async function voteRings(db: Db, now = systemClock.now()) {
  const rows = await db.reviewVote.findMany({ where: { ipHash: { not: null }, createdAt: { gte: addMs(now, -30 * DAY_MS) } }, select: { ipHash: true, userId: true }, take: 50_000 });
  const m = new Map<string, { voters: Set<string>; votes: number }>();
  for (const r of rows) { const e = m.get(r.ipHash!) ?? { voters: new Set<string>(), votes: 0 }; e.voters.add(r.userId); e.votes++; m.set(r.ipHash!, e); }
  const hits = [...m.entries()].filter(([, e]) => e.voters.size >= FRAUD.voteMinVoters).sort((a, b) => b[1].voters.size - a[1].voters.size).slice(0, 20);
  const ids = [...new Set(hits.flatMap(([, e]) => [...e.voters]))];
  const users = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: MINI }) : [];
  const map = new Map(users.map((u) => [u.id, u]));
  return hits.map(([hash, e]) => ({ network: hash.slice(0, 10), votes: e.votes, voters: [...e.voters].flatMap((id) => { const u = map.get(id); return u ? [u] : []; }) }));
}

/** Pure rule: a reporter is "misusing" reports when most of their (enough) reports were rejected or led to no action. */
export function isReportMisuse(total: number, bad: number) {
  return total >= FRAUD.reporterMinReports && bad / total >= FRAUD.reporterBadRate;
}

/** Accounts whose review reports are mostly unfounded (last 90 days). Seller members are marked: flagging competitors/critics is abuse. */
export async function reportMisuse(db: Db, now = systemClock.now()) {
  const rows = await db.report.groupBy({ by: ["reporterId", "status"], where: { createdAt: { gte: addMs(now, -90 * DAY_MS) } }, _count: { _all: true } });
  const per = new Map<string, { total: number; bad: number; upheld: number }>();
  for (const r of rows) {
    const e = per.get(r.reporterId) ?? { total: 0, bad: 0, upheld: 0 };
    e.total += r._count._all;
    if (r.status === "REJECTED" || r.status === "NO_ACTION") e.bad += r._count._all;
    if (r.status === "ACTION_TAKEN") e.upheld += r._count._all;
    per.set(r.reporterId, e);
  }
  const hits = [...per.entries()].filter(([, e]) => isReportMisuse(e.total, e.bad));
  if (!hits.length) return [];
  const ids = hits.map(([id]) => id);
  const [users, members] = await Promise.all([
    db.user.findMany({ where: { id: { in: ids } }, select: MINI }),
    db.sellerMember.findMany({ where: { userId: { in: ids } }, select: { userId: true, seller: { select: { id: true, name: true, slug: true } } } }),
  ]);
  const umap = new Map(users.map((u) => [u.id, u]));
  return hits.map(([id, e]) => ({
    user: umap.get(id) ?? null, ...e, badRate: Math.round((e.bad / e.total) * 100),
    sellers: members.filter((m) => m.userId === id).map((m) => m.seller),
  })).filter((x) => x.user).sort((a, b) => b.bad - a.bad).slice(0, 50);
}
