import { z } from "zod";
import { productImageUrl, systemClock } from "@rp/core";
import type { Db } from "./db";
import { HttpError } from "./http";
import type { Actor } from "./session";
import { getImageResolver } from "./storage";
import { auditProductChange } from "./seller-products";

export const productDecisionInput = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(500).optional(),
}).strict().refine((v) => v.decision === "APPROVE" || (v.reason?.length ?? 0) >= 3, { message: "A reason is required to reject", path: ["reason"] });

/** Oldest first, so listings are reviewed in the order sellers submitted them. */
export async function listPendingProducts(db: Db, take = 50) {
  const rows = await db.product.findMany({
    where: { status: "PENDING", sellerId: { not: null } },
    orderBy: { createdAt: "asc" },
    take,
    select: {
      id: true, name: true, brandName: true, description: true, purchaseUrl: true, storePlatform: true, priceLabel: true, createdAt: true,
      category: { select: { name: true } },
      seller: { select: { id: true, slug: true, name: true, status: true } },
      images: { orderBy: [{ isPrimary: "desc" }, { position: "asc" }], take: 4, select: { publicId: true, format: true } },
    },
  });
  const resolver = getImageResolver();
  return rows.map(({ images, ...p }) => ({ ...p, imageUrls: images.flatMap((i) => (i.publicId ? [productImageUrl(i.publicId, i.format ?? "webp", resolver)] : [])) }));
}

/**
 * Approve (-> ACTIVE) or reject (-> REMOVED) a seller listing waiting in PENDING. Guarded on the current status so two admins cannot
 * both decide, and an admin who belongs to the listing's seller may not decide it (conflict of interest). Audited either way.
 */
export async function decidePendingProduct(db: Db, actor: Actor, productId: string, input: z.infer<typeof productDecisionInput>) {
  const product = await db.product.findFirst({ where: { id: productId, status: "PENDING" }, select: { id: true, sellerId: true } });
  if (!product?.sellerId) throw new HttpError(404, "not_found", "This listing is no longer waiting for approval");
  const member = await db.sellerMember.findFirst({ where: { sellerId: product.sellerId, userId: actor.id }, select: { userId: true } });
  if (member) throw new HttpError(403, "CONFLICT_OF_INTEREST", "You cannot decide a listing of a business you belong to");

  const to = input.decision === "APPROVE" ? "ACTIVE" : "REMOVED";
  return db.$transaction(async (t) => {
    const tx = t as unknown as Db;
    const res = await tx.product.updateMany({ where: { id: productId, status: "PENDING" }, data: { status: to } });
    if (res.count !== 1) throw new HttpError(409, "invalid_transition", "This listing was already decided");
    // The admin has now looked at the listing's photos: record that human clearance on the assets (never a virus-scan stamp).
    if (to === "ACTIVE") {
      await tx.mediaAsset.updateMany({ where: { purpose: "PRODUCT_IMAGE", moderationClearedAt: null, productImage: { is: { productId } } }, data: { moderationClearedAt: systemClock.now() } });
    }
    await auditProductChange(tx, actor, true, input.decision === "APPROVE" ? "product.approve" : "product.reject", productId, {
      sellerId: product.sellerId, from: "PENDING", to, ...(input.reason ? { reason: input.reason } : {}),
    });
    return { id: productId, status: to };
  });
}
