import { assertAuditMetadataClean, systemClock } from "@rp/core";
import { assertSellerSubscribed } from "./billing/service";
import type { Prisma } from "@rp/db";
import type { Db } from "./db";
import { HttpError } from "./http";
import { activeSuspensionWhere } from "./sellers";
import { requireTwoFactor, type Actor } from "./session";

const ADMIN_ROLES: ReadonlySet<string> = new Set(["admin", "super_admin"]);

export interface SellerProductAccess {
  seller: { id: string; name: string; status: string };
  /** True when access comes from platform staff (ADMIN/SUPER_ADMIN with a verified second factor), not seller membership. */
  asStaff: boolean;
}

/**
 * Who may create or change a seller's catalog products: an OWNER/MANAGER of that seller, or ADMIN/SUPER_ADMIN staff with a
 * verified second factor. Moderators get no bypass (they act through the moderation queues). A suspended or closed seller loses
 * catalog access for every member.
 */
export async function authorizeSellerProducts(db: Db, actor: Actor, sellerId: string): Promise<SellerProductAccess> {
  const seller = await db.seller.findUnique({ where: { id: sellerId }, select: { id: true, name: true, status: true } });
  if (!seller) throw new HttpError(404, "not_found", "Seller not found");

  if (ADMIN_ROLES.has(actor.role)) {
    requireTwoFactor(actor);
    return { seller, asStaff: true };
  }

  const member = await db.sellerMember.findUnique({ where: { sellerId_userId: { sellerId, userId: actor.id } }, select: { role: true } });
  if (!member || (member.role !== "OWNER" && member.role !== "MANAGER")) {
    throw new HttpError(403, "forbidden", "Only seller owners and managers can manage products");
  }
  if (seller.status === "CLOSED") throw new HttpError(403, "SELLER_CLOSED", "This business account is closed");
  const suspended = seller.status === "SUSPENDED"
    || !!(await db.enforcementAction.findFirst({ where: activeSuspensionWhere(sellerId, systemClock.now()), select: { id: true } }));
  if (suspended) throw new HttpError(403, "SELLER_SUSPENDED", "This business is suspended and cannot change its catalog");
  await assertSellerSubscribed(db, actor, sellerId); // the business tools are for paying businesses
  return { seller, asStaff: false };
}

/**
 * Status a newly listed product starts in: VERIFIED sellers (and staff) publish straight away; every other seller's listing waits
 * in the admin product-approval queue so unverified businesses cannot put unreviewed listings in front of shoppers.
 */
export function initialProductStatus(access: SellerProductAccess): "ACTIVE" | "PENDING" {
  return access.asStaff || access.seller.status === "VERIFIED" ? "ACTIVE" : "PENDING";
}

/**
 * Reviews that still count for the product (anything not withdrawn or removed). While any exist, sellers may not archive or rename
 * the product: archiving would hide those reviews and renaming would move them onto a different item (FTC 16 CFR 465.7 review
 * suppression). Staff can still do both, audited.
 */
export function countLiveReviews(db: Db, productId: string) {
  return db.review.count({ where: { productId, status: { in: ["PENDING", "PUBLISHED", "HIDDEN"] } } });
}

/** Audit row for a catalog change. Metadata carries ids, enums and field names only (SEC-09(c)). */
export function auditProductChange(db: Db, actor: Actor, asStaff: boolean, action: string, productId: string, metadata: Prisma.InputJsonValue) {
  assertAuditMetadataClean(metadata);
  return db.auditLog.create({ data: { actorType: asStaff ? "STAFF" : "USER", actorId: actor.id, action, entityType: "Product", entityId: productId, metadata } });
}
