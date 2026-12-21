/* eslint-disable @typescript-eslint/no-explicit-any */
import { NOTIFICATION_TYPES, isMandatory, dispatch, type Channel, type Clock, type NotificationPorts, type NotificationType } from "@rp/core";

/** Production notification dispatcher wiring (SEC-M7-01): outbox `notification.requested` -> dispatch() -> in-app row + email job. */
const TYPE_MAP: Record<string, NotificationType> = { CONTENT_PUBLISHED: "REVIEW_PUBLISHED" };
const known = new Set<string>(NOTIFICATION_TYPES);

export const prismaNotificationPorts = (db: any, enqueue: (name: string, data: unknown, opts: { jobId: string }) => Promise<unknown>): NotificationPorts => ({
  async disabled(recipientId, type) {
    const rows: { channel: Channel }[] = await db.notificationPreference.findMany({ where: { userId: recipientId, type, enabled: false }, select: { channel: true } });
    return new Set(rows.map((r) => r.channel));
  },
  async insertInApp(row) {
    try { await db.notification.create({ data: { ...row, data: row.data as never } }); return true; }
    catch (e) { if ((e as { code?: string }).code === "P2002") return false; throw e; }
  },
  /** Counts non-mandatory notifications created in the window (the row being dispatched included, so the cap is approximate and errs low). */
  async recentEmails(recipientId, since) { return db.notification.count({ where: { recipientId, createdAt: { gte: since }, type: { in: NOTIFICATION_TYPES.filter((t) => !isMandatory(t)) } } }); },
  async enqueueEmail(jobId, e) { await enqueue("notification.email", { userId: e.recipientId, type: e.type }, { jobId }); },
});

/** Resolves the recipient from server-side state only (the payload carries ids, never an address). REVIEW targets resolve the author and USER targets (NEW_FOLLOWER) the followed user; seller-reply recipients are not derivable here, so they are skipped, not guessed. */
export async function handleNotificationRequested(db: any, ports: NotificationPorts, clock: Clock, eventId: string, p: { targetType?: string; targetId?: string; caseId?: string; type?: string; actorId?: string }): Promise<"DELIVERED" | "DUPLICATE" | "SKIPPED"> {
  const type = TYPE_MAP[p.type ?? ""] ?? (p.type as NotificationType);
  if (!p.type || !known.has(type) || p.type === "REPORT_RESOLVED") return "SKIPPED"; // reporter recipients are not in this payload: never guess a recipient
  let recipientId: string | null = null;
  if (p.targetType === "REVIEW" && p.targetId) recipientId = (await db.review.findUnique({ where: { id: p.targetId }, select: { authorId: true } }))?.authorId ?? null;
  else if (p.targetType === "USER" && type === "NEW_FOLLOWER" && p.targetId) recipientId = (await db.user.findFirst({ where: { id: p.targetId, status: "ACTIVE" }, select: { id: true } }))?.id ?? null;
  if (!recipientId) return "SKIPPED";
  const isUser = p.targetType === "USER";
  // NEW_FOLLOWER: the web app writes the in-app row right after the follow (server/social.ts notifyUser, group key
  // `follow:<actor>`). Writing the same key here keeps one row (a second key showed every follow twice) and still covers a
  // failed web write. Always "inserted", so the (daily grouped) e-mail goes out whichever side wrote the row.
  const actorId = p.actorId;
  const via: NotificationPorts = type !== "NEW_FOLLOWER" ? ports : {
    ...ports,
    async insertInApp(row) {
      if (!actorId) return true;
      const blocked = await db.userBlock.findFirst({ where: { OR: [{ blockerId: recipientId, blockedId: actorId }, { blockerId: actorId, blockedId: recipientId }] }, select: { blockerId: true } });
      if (blocked) return true;
      const actor = await db.user.findUnique({ where: { id: actorId }, select: { handle: true, displayName: true } });
      await ports.insertInApp({ ...row, entityType: "User", entityId: actorId, groupKey: `follow:${actorId}`, data: actor ? { actorHandle: actor.handle, actorName: actor.displayName } : null });
      return true;
    },
  };
  const r = await dispatch(via, { eventId, type, recipientId, actorId: isUser ? p.actorId ?? null : undefined, entityType: isUser ? "User" : p.targetType === "REVIEW" ? "Review" : "SellerReply", entityId: p.targetId ?? undefined, at: clock.now() });
  return r.duplicate ? "DUPLICATE" : "DELIVERED";
}
