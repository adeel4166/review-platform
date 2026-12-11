import { describe, expect, it, vi } from "vitest";
import type { NotificationPorts } from "@rp/core";
import { REMINDER_AFTER_MS, sendReviewRequestEmail, sweepReviewReminders, sweepSellerReviewAlerts } from "./seller-growth";

const NOW = new Date("2026-12-11T10:00:00Z");

function ports() {
  const rows: { recipientId: string; groupKey: string; type: string }[] = [];
  const p: NotificationPorts = {
    disabled: async () => new Set(),
    insertInApp: async (r) => { if (rows.some((x) => x.recipientId === r.recipientId && x.groupKey === r.groupKey)) return false; rows.push(r as never); return true; },
    recentEmails: async () => 0,
    enqueueEmail: vi.fn<(k: string, e: unknown) => Promise<void>>(async () => undefined),
  };
  return { p, rows };
}

describe("seller review alerts", () => {
  it("notifies every member except the author, once per review", async () => {
    const db = {
      review: { findMany: async () => [{ id: "rv1", rating: 2, authorId: "u3", publishedAt: NOW, product: { name: "Phone", slug: "phone", sellerId: "s1" } }] },
      sellerMember: { findMany: async () => [{ sellerId: "s1", userId: "u1" }, { sellerId: "s1", userId: "u2" }, { sellerId: "s1", userId: "u3" }] },
    };
    const { p, rows } = ports();
    expect(await sweepSellerReviewAlerts(db, p, NOW)).toEqual({ reviews: 1, delivered: 2 });
    expect(rows.map((r) => r.recipientId)).toEqual(["u1", "u2"]);
    expect(rows[0]).toMatchObject({ type: "SELLER_NEW_REVIEW", data: { rating: 2, productSlug: "phone", sellerId: "s1" } });
    expect(await sweepSellerReviewAlerts(db, p, NOW)).toEqual({ reviews: 1, delivered: 0 }); // overlapping sweep: no duplicates
  });
});

describe("review request emails", () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: "r1", email: "a@example.com", customerName: "Ali", inviteUrl: "https://rp.test/products/phone/review?invite=t", sentAt: null, remindedAt: null, reviewedAt: null,
    createdAt: NOW, seller: { name: "Shop" }, product: { name: "Phone" }, ...over,
  });

  it("sends the first email once", async () => {
    const send = vi.fn<(m: { subject: string; to: string }, o: unknown) => Promise<{ providerMessageId: string }>>(async () => ({ providerMessageId: "m" }));
    const db = { reviewRequest: { findUnique: async () => row(), updateMany: vi.fn(async () => ({ count: 1 })) } };
    expect(await sendReviewRequestEmail({ db, mail: { send }, now: NOW }, "r1", "k")).toBe("SENT");
    expect(send.mock.calls[0]![0]).toMatchObject({ to: "a@example.com", subject: "Shop asks for your review of Phone" });
    const sent = { reviewRequest: { findUnique: async () => row({ sentAt: NOW }), updateMany: vi.fn() } };
    expect(await sendReviewRequestEmail({ db: sent, mail: { send }, now: NOW }, "r1", "k")).toBe("SKIPPED");
  });

  it("reminds once after the delay", async () => {
    const send = vi.fn<(m: { subject: string }, o: unknown) => Promise<{ providerMessageId: string }>>(async () => ({ providerMessageId: "m" }));
    const findMany = vi.fn<(a: { where: { sentAt: { lte: Date } } }) => Promise<unknown[]>>(async () => [row({ sentAt: new Date(NOW.getTime() - REMINDER_AFTER_MS - 1) })]);
    const db = { reviewRequest: { findMany, updateMany: vi.fn(async () => ({ count: 1 })) } };
    expect(await sweepReviewReminders({ db, mail: { send }, now: NOW })).toEqual({ reminded: 1 });
    expect(findMany.mock.calls[0]![0].where.sentAt.lte.getTime()).toBe(NOW.getTime() - REMINDER_AFTER_MS);
    expect(send.mock.calls[0]![0].subject).toBe("Reminder: how was Phone?");
  });
});
