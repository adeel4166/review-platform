import { z } from "zod";
import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { optText, pageNo, staffAudit } from "./common";

export const sellerSearchQuery = z.object({
  q: optText(120),
  status: z.enum(["UNVERIFIED", "PENDING_VERIFICATION", "VERIFIED", "SUSPENDED", "CLOSED"]).optional().catch(undefined),
  warned: z.enum(["1"]).optional().catch(undefined),
  page: pageNo,
});
export const sellerWarningInput = z.object({ text: z.string().trim().min(10).max(500).nullable() }).strict();
const PAGE = 50;

/** Admin seller directory: name/slug/id search, status filter and "has public warning". */
export async function searchSellers(db: Db, q: z.infer<typeof sellerSearchQuery>) {
  const where = {
    AND: [
      q.q ? { OR: [{ id: q.q }, { slug: { contains: q.q.toLowerCase() } }, { name: { contains: q.q } }] } : {},
      q.status ? { status: q.status } : {},
      q.warned ? { warningText: { not: null } } : {},
    ],
  };
  const [rows, total] = await Promise.all([
    db.seller.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * PAGE, take: PAGE,
      select: { id: true, slug: true, name: true, status: true, plan: true, planUntil: true, trustBand: true, warningText: true, warningAt: true, createdAt: true, _count: { select: { products: true, members: true } } },
    }),
    db.seller.count({ where }),
  ]);
  return { items: rows, total, page: q.page, pageSize: PAGE };
}

/**
 * Public "consumer warning" on a business profile (Trustpilot-style): set when a business bought reviews, pressured reviewers or
 * abused reports. `null` clears it. Shown on the public seller page and audited.
 */
export async function setSellerWarning(db: Db, actor: Actor, sellerId: string, input: z.infer<typeof sellerWarningInput>, now = systemClock.now()) {
  const s = await db.seller.findUnique({ where: { id: sellerId }, select: { id: true, warningText: true } });
  if (!s) throw new HttpError(404, "not_found", "Seller not found");
  await db.$transaction([
    db.seller.update({ where: { id: sellerId }, data: input.text ? { warningText: input.text, warningAt: now } : { warningText: null, warningAt: null } }),
    db.auditLog.create({ data: staffAudit(actor, input.text ? "seller.warning.set" : "seller.warning.clear", "Seller", sellerId, { text: input.text, previous: s.warningText }) }),
  ]);
  return { warningText: input.text, warningAt: input.text ? now : null };
}
