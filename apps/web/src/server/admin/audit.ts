import { z } from "zod";
import { addMs, systemClock } from "@rp/core";
import type { Db } from "../db";
import { DAY_MS, optText, pageNo } from "./common";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
export const auditFilter = z.object({
  action: optText(64), actorId: optText(64), entityType: optText(32), entityId: optText(64),
  actorType: z.enum(["USER", "STAFF", "AI", "SYSTEM"]).optional().catch(undefined),
  from: day, to: day, page: pageNo,
});
export type AuditFilter = z.infer<typeof auditFilter>;
export const AUDIT_PAGE = 50;
export const AUDIT_EXPORT_MAX = 10_000;

function where(f: AuditFilter) {
  return {
    ...(f.action ? { action: { startsWith: f.action } } : {}),
    ...(f.actorId ? { actorId: f.actorId } : {}),
    ...(f.actorType ? { actorType: f.actorType } : {}),
    ...(f.entityType ? { entityType: f.entityType } : {}),
    ...(f.entityId ? { entityId: f.entityId } : {}),
    ...(f.from || f.to ? { createdAt: { ...(f.from ? { gte: new Date(`${f.from}T00:00:00Z`) } : {}), ...(f.to ? { lt: addMs(new Date(`${f.to}T00:00:00Z`), DAY_MS) } : {}) } } : {}),
  };
}
const select = { id: true, actorType: true, actorId: true, action: true, entityType: true, entityId: true, metadata: true, createdAt: true } as const;

/** Filtered, paged audit trail (newest first) with the acting staff member's handle. */
export async function searchAudit(db: Db, f: AuditFilter) {
  const w = where(f);
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where: w, orderBy: { id: "desc" }, skip: (f.page - 1) * AUDIT_PAGE, take: AUDIT_PAGE, select }),
    db.auditLog.count({ where: w }),
  ]);
  const actors = await handles(db, rows.map((r) => r.actorId));
  return { items: rows.map((r) => ({ ...r, id: String(r.id), actorHandle: r.actorId ? actors.get(r.actorId) ?? null : null })), total, page: f.page, pageSize: AUDIT_PAGE };
}

async function handles(db: Db, ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  const users = unique.length ? await db.user.findMany({ where: { id: { in: unique } }, select: { id: true, handle: true } }) : [];
  return new Map(users.map((u) => [u.id, u.handle]));
}

/** RFC 4180 cell; also neutralises spreadsheet formulas (=, +, -, @ at the start). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : typeof v === "string" ? v : v instanceof Date ? v.toISOString() : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csvRow = (cells: unknown[]) => cells.map(csvCell).join(",");

/** CSV export of the filtered audit trail (capped). */
export async function auditCsv(db: Db, f: AuditFilter): Promise<string> {
  const rows = await db.auditLog.findMany({ where: where(f), orderBy: { id: "desc" }, take: AUDIT_EXPORT_MAX, select });
  const actors = await handles(db, rows.map((r) => r.actorId));
  const lines = [csvRow(["id", "createdAt", "actorType", "actorId", "actorHandle", "action", "entityType", "entityId", "metadata"])];
  for (const r of rows) lines.push(csvRow([String(r.id), r.createdAt, r.actorType, r.actorId, r.actorId ? actors.get(r.actorId) : "", r.action, r.entityType, r.entityId, r.metadata]));
  return `${lines.join("\r\n")}\r\n`;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Team performance over the last `days`: actions per staff member (from the audit trail) and how fast queues are cleared. */
export async function staffPerformance(db: Db, days = 30, now = systemClock.now()) {
  const since = addMs(now, -days * DAY_MS);
  const [perActor, perAction, staff, cases, appeals] = await Promise.all([
    db.auditLog.groupBy({ by: ["actorId"], where: { actorType: "STAFF", createdAt: { gte: since } }, _count: { _all: true }, _max: { createdAt: true } }),
    db.auditLog.groupBy({ by: ["actorId", "action"], where: { actorType: "STAFF", createdAt: { gte: since } }, _count: { _all: true } }),
    db.userRole.findMany({ select: { role: true, user: { select: { id: true, handle: true, displayName: true } } } }),
    db.moderationCase.findMany({ where: { resolvedAt: { gte: since } }, select: { createdAt: true, resolvedAt: true }, take: 5000 }),
    db.appeal.findMany({ where: { decidedAt: { gte: since } }, select: { status: true }, take: 5000 }),
  ]);
  const people = new Map<string, { id: string; handle: string; name: string; roles: string[] }>();
  for (const r of staff) {
    const p = people.get(r.user.id) ?? { id: r.user.id, handle: r.user.handle, name: r.user.displayName, roles: [] };
    p.roles.push(r.role);
    people.set(r.user.id, p);
  }
  const rows = perActor.filter((a) => a.actorId).map((a) => {
    const top = perAction.filter((x) => x.actorId === a.actorId).sort((x, y) => y._count._all - x._count._all).slice(0, 3).map((x) => ({ action: x.action, count: x._count._all }));
    const p = people.get(a.actorId!);
    return { id: a.actorId!, handle: p?.handle ?? null, name: p?.name ?? null, roles: p?.roles ?? [], actions: a._count._all, lastAt: a._max.createdAt, top };
  }).sort((x, y) => y.actions - x.actions);
  // Staff who did nothing in the period are listed too, so idle seats are visible.
  for (const p of people.values()) if (!rows.some((r) => r.id === p.id)) rows.push({ id: p.id, handle: p.handle, name: p.name, roles: p.roles, actions: 0, lastAt: null, top: [] });
  const hours = cases.filter((c) => c.resolvedAt).map((c) => (c.resolvedAt!.getTime() - c.createdAt.getTime()) / 3_600_000);
  const overturned = appeals.filter((a) => a.status === "OVERTURNED" || a.status === "PARTIALLY_OVERTURNED").length;
  return {
    days, staff: rows,
    cases: { resolved: cases.length, medianHours: hours.length ? Math.round(median(hours)! * 10) / 10 : null },
    appeals: { decided: appeals.length, overturned, overturnRate: appeals.length ? Math.round((overturned / appeals.length) * 1000) / 10 : 0 },
  };
}
