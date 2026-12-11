/* eslint-disable @typescript-eslint/no-explicit-any */
import { dispatch, renderMail, type MailProvider, type NotificationPorts } from "@rp/core";

const DAY = 24 * 60 * 60_000;
/** Reminder goes once, this long after the first email, while the invite link is still valid (60 days). */
export const REMINDER_AFTER_MS = 5 * DAY;
const LINK_VALID_MS = 60 * DAY;

/**
 * Seller growth: tell every member of the business when a review on one of its products goes live (in-app, push via the push
 * sweep, email via the usual `notification.email` job). The groupKey is per review, so overlapping sweeps never notify twice.
 */
export async function sweepSellerReviewAlerts(db: any, ports: NotificationPorts, since: Date, limit = 200): Promise<{ reviews: number; delivered: number }> {
  const reviews: { id: string; rating: number; authorId: string; publishedAt: Date | null; product: { name: string; slug: string; sellerId: string | null } }[] =
    await db.review.findMany({
      where: { status: "PUBLISHED", publishedAt: { gte: since }, product: { sellerId: { not: null } } },
      orderBy: { publishedAt: "asc" },
      take: limit,
      select: { id: true, rating: true, authorId: true, publishedAt: true, product: { select: { name: true, slug: true, sellerId: true } } },
    });
  if (!reviews.length) return { reviews: 0, delivered: 0 };
  const sellerIds = [...new Set(reviews.map((r) => r.product.sellerId!))];
  const members: { sellerId: string; userId: string }[] = await db.sellerMember.findMany({ where: { sellerId: { in: sellerIds } }, select: { sellerId: true, userId: true } });
  let delivered = 0;
  for (const r of reviews) {
    for (const m of members) {
      if (m.sellerId !== r.product.sellerId || m.userId === r.authorId) continue;
      const out = await dispatch(ports, {
        eventId: `rev_${r.id}`,
        type: "SELLER_NEW_REVIEW",
        recipientId: m.userId,
        entityType: "Review",
        entityId: r.id,
        data: { rating: r.rating, productName: r.product.name, productSlug: r.product.slug, sellerId: m.sellerId },
        at: r.publishedAt!, // non-null: the query filters on publishedAt >= since
      });
      if (!out.duplicate) delivered++;
    }
  }
  return { reviews: reviews.length, delivered };
}

type RequestRow = { id: string; email: string | null; customerName: string | null; inviteUrl: string; sentAt: Date | null; remindedAt: Date | null; reviewedAt: Date | null; createdAt: Date; seller: { name: string }; product: { name: string } };
const requestSelect = { id: true, email: true, customerName: true, inviteUrl: true, sentAt: true, remindedAt: true, reviewedAt: true, createdAt: true, seller: { select: { name: true } }, product: { select: { name: true } } };

function requestMail(r: RequestRow, reminder: boolean) {
  return renderMail("review_request", r.email!, { url: r.inviteUrl, seller: r.seller.name, product: r.product.name, name: r.customerName ?? "", reminder: reminder ? "1" : "0" });
}

/** Outbox `seller.review_request_created` {requestId}: the first email. Idempotent: a request that was already sent is skipped. */
export async function sendReviewRequestEmail(d: { db: any; mail: MailProvider; now: Date }, requestId: string, jobKey: string): Promise<"SENT" | "SKIPPED"> {
  const r: RequestRow | null = await d.db.reviewRequest.findUnique({ where: { id: requestId }, select: requestSelect });
  if (!r?.email || r.sentAt || r.reviewedAt) return "SKIPPED";
  const claimed = await d.db.reviewRequest.updateMany({ where: { id: r.id, sentAt: null }, data: { sentAt: d.now } });
  if (claimed.count !== 1) return "SKIPPED";
  await d.mail.send(requestMail(r, false), { idempotencyKey: jobKey });
  return "SENT";
}

/** Hourly: one reminder for email requests that got no review after REMINDER_AFTER_MS, while the link still works. */
export async function sweepReviewReminders(d: { db: any; mail: MailProvider; now: Date }, limit = 200): Promise<{ reminded: number }> {
  const rows: RequestRow[] = await d.db.reviewRequest.findMany({
    where: { channel: "EMAIL", sentAt: { lte: new Date(d.now.getTime() - REMINDER_AFTER_MS) }, remindedAt: null, reviewedAt: null, createdAt: { gt: new Date(d.now.getTime() - LINK_VALID_MS + DAY) } },
    orderBy: { sentAt: "asc" },
    take: limit,
    select: requestSelect,
  });
  let reminded = 0;
  for (const r of rows) {
    if (!r.email) continue;
    const claimed = await d.db.reviewRequest.updateMany({ where: { id: r.id, remindedAt: null, reviewedAt: null }, data: { remindedAt: d.now } });
    if (claimed.count !== 1) continue;
    await d.mail.send(requestMail(r, true), { idempotencyKey: `rr-remind__${r.id}` });
    reminded++;
  }
  return { reminded };
}
