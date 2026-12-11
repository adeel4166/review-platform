import { z } from "zod";
import { systemClock } from "@rp/core";
import type { Db } from "../db";
import type { Actor } from "../session";
import { staffAudit } from "./common";

export const AUDIENCES = ["all", "sellers", "staff"] as const;
export const announcementInput = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(3).max(1000),
  url: z.string().trim().max(500).regex(/^(\/(?!\/)|https:\/\/)/, "Use an in-app path (/…) or an https:// link").nullable().optional(),
  audience: z.enum(AUDIENCES),
}).strict();
export const FANOUT_BATCH = 1000;

function audienceWhere(a: (typeof AUDIENCES)[number]) {
  if (a === "sellers") return { status: "ACTIVE" as const, sellerMemberships: { some: {} } };
  if (a === "staff") return { status: "ACTIVE" as const, roles: { some: {} } };
  return { status: "ACTIVE" as const };
}

/**
 * Broadcast: one SYSTEM_ANNOUNCEMENT notification per recipient (in batches), honouring each user's in-app opt-out.
 * The worker then pushes it to their phones (title/body from the notification data).
 */
export async function sendAnnouncement(db: Db, actor: Actor, input: z.infer<typeof announcementInput>, now = systemClock.now()) {
  const a = await db.announcement.create({ data: { title: input.title, body: input.body, url: input.url ?? null, audience: input.audience, createdById: actor.id, createdAt: now }, select: { id: true } });
  const optedOut = new Set((await db.notificationPreference.findMany({ where: { type: "SYSTEM_ANNOUNCEMENT", channel: "IN_APP", enabled: false }, select: { userId: true } })).map((p) => p.userId));
  const data = { title: input.title, body: input.body, url: input.url ?? null, preview: input.body.slice(0, 140) };
  let cursor: string | undefined;
  let sent = 0;
  for (;;) {
    const ids = (await db.user.findMany({ where: { ...audienceWhere(input.audience), ...(cursor ? { id: { gt: cursor } } : {}) }, orderBy: { id: "asc" }, take: FANOUT_BATCH, select: { id: true } })).map((u) => u.id);
    if (!ids.length) break;
    const to = ids.filter((id) => !optedOut.has(id));
    if (to.length) {
      const r = await db.notification.createMany({
        data: to.map((recipientId) => ({ recipientId, actorId: actor.id, type: "SYSTEM_ANNOUNCEMENT" as const, entityType: "Announcement", entityId: a.id, groupKey: `ann:${a.id}`, data, createdAt: now })),
        skipDuplicates: true,
      });
      sent += r.count;
    }
    cursor = ids[ids.length - 1];
    if (ids.length < FANOUT_BATCH) break;
  }
  await db.announcement.update({ where: { id: a.id }, data: { recipients: sent } });
  await db.auditLog.create({ data: staffAudit(actor, "announcement.send", "Announcement", a.id, { audience: input.audience, recipients: sent, title: input.title }) });
  return { id: a.id, recipients: sent };
}

export async function listAnnouncements(db: Db) {
  const rows = await db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  const authors = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdById))] } }, select: { id: true, handle: true } });
  const m = new Map(authors.map((u) => [u.id, u.handle]));
  return rows.map((r) => ({ ...r, author: m.get(r.createdById) ?? null }));
}
