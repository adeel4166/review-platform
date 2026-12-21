import { z } from "zod";
import { addMs, systemClock } from "@rp/core";
import type { Db } from "./db";
import { HttpError } from "./http";
import type { Actor } from "./session";
import { effectivePlan } from "./business-plans";
import { createInvite } from "./review-invites";
import { authorizeSellerProducts } from "./seller-products";
import { isVerifiedAdmin } from "./verified-staff";

const DAY = 24 * 60 * 60 * 1000;
/** Staff bypass needs a verified second factor (m3b-spec 2.9), like requireAdmin. */
const isStaff = (a: Actor) => isVerifiedAdmin(a);

/** Monthly review-request allowance (rolling 30 days). Email costs us sending reputation, so Free is small. */
export const REQUEST_LIMITS = { FREE: { email: 50, link: 300 }, PRO: { email: 1000, link: 3000 } } as const;
/** The same customer is not asked twice for the same product within this window. */
export const REQUEST_DEDUP_DAYS = 30;
export const MAX_RECIPIENTS = 500;

/** Any member of the business (or staff) may read its seller-growth data; everyone else gets 404 (cannot tell it exists). */
export async function requireSellerMember(db: Db, actor: Actor, sellerId: string): Promise<{ role: string | null }> {
  if (isStaff(actor)) return { role: null };
  const m = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { role: true } });
  if (!m) throw new HttpError(404, "not_found", "Not found");
  return { role: m.role };
}

export const reviewRequestInput = z.discriminatedUnion("channel", [
  z.object({
    channel: z.literal("EMAIL"),
    productId: z.string().min(1).max(191),
    recipients: z.array(z.object({ email: z.string().trim().toLowerCase().email().max(254), name: z.string().trim().max(120).optional() }).strict()).min(1).max(MAX_RECIPIENTS),
  }).strict(),
  z.object({
    channel: z.literal("LINK"),
    productId: z.string().min(1).max(191),
    count: z.number().int().min(1).max(50).default(1),
    name: z.string().trim().max(120).optional(),
  }).strict(),
]);

/** Splits pasted text or a CSV (email[,name] per line; a header row is ignored) into recipients. Pure, exported for tests. */
export function parseRecipients(text: string): { recipients: { email: string; name?: string }[]; invalid: number } {
  const seen = new Set<string>();
  const recipients: { email: string; name?: string }[] = [];
  let invalid = 0;
  const lines = text.split(/\r?\n/);
  for (const [i, line] of lines.entries()) {
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const emailCell = cells.find((c) => c.includes("@"));
    if (!line.trim() || (i === 0 && !emailCell && /e-?mail/i.test(line))) continue; // blank line or CSV header
    const email = emailCell?.toLowerCase() ?? "";
    if (!z.string().email().max(254).safeParse(email).success) { invalid++; continue; }
    if (seen.has(email)) continue;
    seen.add(email);
    const name = cells.find((c) => c && c !== emailCell && !c.includes("@"));
    recipients.push(name ? { email, name: name.slice(0, 120) } : { email });
  }
  return { recipients, invalid };
}

export const whatsappUrl = (url: string, product: string, seller: string) =>
  `https://wa.me/?text=${encodeURIComponent(`${seller}: please share your honest review of ${product}. ${url}`)}`;

async function planOf(db: Db, sellerId: string) {
  const s = await db.seller.findUnique({ where: { id: sellerId }, select: { plan: true, planUntil: true } });
  return s ? effectivePlan(s) : "FREE";
}

/**
 * Creates review requests: EMAIL (one invite link per address, mailed by the worker, one reminder after 5 days) or LINK (links
 * to share over WhatsApp / SMS / in person). Every customer gets the same neutral request; nothing depends on their opinion.
 */
export async function createReviewRequests(db: Db, actor: Actor, sellerId: string, input: z.infer<typeof reviewRequestInput>, base: string, now = systemClock.now()) {
  const { seller } = await authorizeSellerProducts(db, actor, sellerId);
  const product = await db.product.findFirst({ where: { id: input.productId, sellerId, status: "ACTIVE" }, select: { id: true, slug: true, name: true } });
  if (!product) throw new HttpError(404, "not_found", "Only live products of this business can get review requests");
  const plan = isStaff(actor) ? "PRO" : await planOf(db, sellerId);
  const limits = REQUEST_LIMITS[plan];
  const since = addMs(now, -30 * DAY);
  const used = await db.reviewRequest.count({ where: { sellerId, channel: input.channel, createdAt: { gte: since } } });
  const wanted = input.channel === "EMAIL" ? input.recipients.length : input.count;
  const left = (input.channel === "EMAIL" ? limits.email : limits.link) - used;
  if (wanted > left) {
    throw new HttpError(429, "request_limit", `Monthly limit reached: ${Math.max(0, left)} ${input.channel === "EMAIL" ? "emails" : "links"} left on the ${plan === "PRO" ? "Pro" : "Free"} plan`);
  }

  const mkLink = () => {
    const { token, nonce } = createInvite(product.id, now);
    return { nonce, url: `${base}/products/${product.slug}/review?invite=${encodeURIComponent(token)}` };
  };

  if (input.channel === "LINK") {
    const links: { id: string; url: string; whatsapp: string }[] = [];
    for (let i = 0; i < input.count; i++) {
      const l = mkLink();
      const row = await db.reviewRequest.create({
        data: { sellerId, productId: product.id, channel: "LINK", customerName: input.name ?? null, inviteNonce: l.nonce, inviteUrl: l.url, createdById: actor.id, createdAt: now },
        select: { id: true },
      });
      links.push({ id: row.id, url: l.url, whatsapp: whatsappUrl(l.url, product.name, seller.name) });
    }
    return { created: links.length, skipped: 0, links };
  }

  const recent = await db.reviewRequest.findMany({
    where: { productId: product.id, channel: "EMAIL", email: { in: input.recipients.map((r) => r.email) }, createdAt: { gte: addMs(now, -REQUEST_DEDUP_DAYS * DAY) } },
    select: { email: true },
  });
  const skip = new Set(recent.map((r) => r.email));
  let created = 0;
  for (const r of input.recipients) {
    if (skip.has(r.email)) continue;
    skip.add(r.email);
    const l = mkLink();
    await db.$transaction(async (tx) => {
      const row = await tx.reviewRequest.create({
        data: { sellerId, productId: product.id, channel: "EMAIL", email: r.email, customerName: r.name ?? null, inviteNonce: l.nonce, inviteUrl: l.url, createdById: actor.id, createdAt: now },
        select: { id: true },
      });
      await tx.outboxEvent.create({ data: { type: "seller.review_request_created", aggregateId: row.id, payload: { requestId: row.id } } });
    });
    created++;
  }
  await db.auditLog.create({ data: { actorType: "USER", actorId: actor.id, action: "seller.review_requests.created", entityType: "Seller", entityId: sellerId, metadata: { productId: product.id, created } } });
  return { created, skipped: input.recipients.length - created, links: [] };
}

/** Requests list + 30-day stats for the "Get reviews" page. Email addresses are shown masked. */
export async function listReviewRequests(db: Db, actor: Actor, sellerId: string, page = 1, now = systemClock.now()) {
  await requireSellerMember(db, actor, sellerId);
  const pageSize = 25;
  const since = addMs(now, -30 * DAY);
  const [rows, total, sent30, reviewed30, plan, usedEmail, usedLink] = await Promise.all([
    db.reviewRequest.findMany({
      where: { sellerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { id: true, channel: true, email: true, customerName: true, sentAt: true, remindedAt: true, reviewedAt: true, createdAt: true, product: { select: { name: true, slug: true } } },
    }),
    db.reviewRequest.count({ where: { sellerId } }),
    db.reviewRequest.count({ where: { sellerId, createdAt: { gte: since } } }),
    db.reviewRequest.count({ where: { sellerId, createdAt: { gte: since }, reviewedAt: { not: null } } }),
    planOf(db, sellerId),
    db.reviewRequest.count({ where: { sellerId, channel: "EMAIL", createdAt: { gte: since } } }),
    db.reviewRequest.count({ where: { sellerId, channel: "LINK", createdAt: { gte: since } } }),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id,
      channel: r.channel,
      email: r.email ? maskEmail(r.email) : null,
      customerName: r.customerName,
      product: r.product,
      status: r.reviewedAt ? "REVIEWED" : r.remindedAt ? "REMINDED" : r.sentAt ? "SENT" : r.channel === "EMAIL" ? "QUEUED" : "CREATED",
      createdAt: r.createdAt.toISOString(),
    })),
    page,
    pageSize,
    total,
    stats: { requests30: sent30, reviews30: reviewed30, conversion: sent30 ? Math.round((reviewed30 / sent30) * 100) : null },
    plan,
    limits: REQUEST_LIMITS[plan],
    used: { email: usedEmail, link: usedLink },
  };
}

export function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(6, user.length - 2)))}@${domain}`;
}

/**
 * QR code (SVG) for a product's public review page, to print on parcels, receipts or the shop counter. It carries no invite token
 * (a printed code is shared by many people, and an invite link labels one review), so reviews from it are not "invited".
 */
export async function productReviewQr(db: Db, actor: Actor, sellerId: string, productId: string, base: string): Promise<{ svg: string; url: string; slug: string }> {
  await requireSellerMember(db, actor, sellerId);
  const product = await db.product.findFirst({ where: { id: productId, sellerId, status: "ACTIVE" }, select: { slug: true } });
  if (!product) throw new HttpError(404, "not_found", "Only live products of this business have a review QR code");
  const url = `${base}/products/${product.slug}/review`;
  const { default: QRCode } = await import("qrcode");
  const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 2, width: 512, color: { dark: "#151a2e", light: "#ffffff" } });
  return { svg, url, slug: product.slug };
}
