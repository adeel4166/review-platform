import { z } from "zod";
import { systemClock } from "@rp/core";
import { requireSafeStoreUrl } from "@/server/outbound";
import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireUser } from "@/server/session";
import { auditProductChange, authorizeSellerProducts, countLiveReviews, initialProductStatus } from "@/server/seller-products";

export const runtime = "nodejs";

const patchInput = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  purchaseUrl: z.string().trim().max(500).nullable().optional(),
  storePlatform: z.string().trim().max(40).nullable().optional(),
  priceLabel: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
}).strict();

/** undefined = unchanged, null = cleared; anything else must pass the shared store-link safety rules (server/outbound.ts). */
function normalizeUrl(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw.trim() === "") return null;
  return requireSafeStoreUrl(raw);
}

/** Product states a seller can still manage (REMOVED/MERGED are staff outcomes and look missing). */
const MANAGEABLE = ["ACTIVE", "PENDING", "ARCHIVED"] as const;

const LOCKED_ARCHIVE = "Products with customer reviews can't be archived, because that would hide those reviews. Contact support if the product is discontinued.";
const LOCKED_RENAME = "This product already has customer reviews, so its name is locked. Contact support if it needs correcting.";

/** Update a seller's product (name, store link, platform, price, description, ACTIVE/ARCHIVED status). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ sellerId: string; productId: string }> },
) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId, productId } = await params;
    const access = await authorizeSellerProducts(db, actor, sellerId);

    const existing = await db.product.findFirst({ where: { id: productId, sellerId, status: { in: [...MANAGEABLE] } }, select: { id: true, name: true, status: true } });
    if (!existing) throw new HttpError(404, "not_found", "Product not found");

    const input = patchInput.parse(await readJson(req));
    const purchaseUrl = normalizeUrl(input.purchaseUrl);

    const renaming = input.name !== undefined && input.name !== existing.name;
    const archiving = input.status === "ARCHIVED" && existing.status !== "ARCHIVED";
    let nextStatus: "ACTIVE" | "PENDING" | "ARCHIVED" | undefined = input.status;
    if (!access.asStaff) {
      if ((renaming || archiving) && (await countLiveReviews(db, productId)) > 0) {
        throw new HttpError(409, "product_has_reviews", archiving ? LOCKED_ARCHIVE : LOCKED_RENAME);
      }
      if (input.status === "ACTIVE") {
        if (existing.status === "PENDING") throw new HttpError(409, "pending_approval", "This product is waiting for approval and will go live once it is approved.");
        // Restoring an archived listing goes back through approval unless the business is verified.
        if (existing.status === "ARCHIVED") nextStatus = initialProductStatus(access);
      }
    }
    if (nextStatus === existing.status) nextStatus = undefined;

    const changed = [
      ...(renaming ? ["name"] : []),
      ...(input.description !== undefined ? ["description"] : []),
      ...(purchaseUrl !== undefined ? ["purchaseUrl"] : []),
      ...(input.storePlatform !== undefined ? ["storePlatform"] : []),
      ...(input.priceLabel !== undefined ? ["priceLabel"] : []),
    ];

    const updated = await db.$transaction(async (t) => {
      const tx = t as unknown as typeof db;
      const row = await tx.product.update({
        where: { id: productId },
        data: {
          ...(renaming ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(purchaseUrl !== undefined ? { purchaseUrl } : {}),
          ...(input.storePlatform !== undefined ? { storePlatform: input.storePlatform } : {}),
          ...(input.priceLabel !== undefined ? { priceLabel: input.priceLabel, priceUpdatedAt: input.priceLabel ? systemClock.now() : null } : {}),
          ...(nextStatus !== undefined ? { status: nextStatus } : {}),
        },
        select: { id: true, name: true, status: true, purchaseUrl: true, storePlatform: true, priceLabel: true },
      });
      if (changed.length || nextStatus !== undefined) {
        await auditProductChange(tx, actor, access.asStaff, nextStatus !== undefined ? "product.status_change" : "product.update", productId, {
          sellerId, fields: changed, ...(nextStatus !== undefined ? { from: existing.status, to: nextStatus } : {}),
        });
      }
      return row;
    });

    return json(updated, 200);
  });
}

/** Archive a seller's product so it is hidden from public catalog without breaking existing review history. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ sellerId: string; productId: string }> },
) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId, productId } = await params;
    const access = await authorizeSellerProducts(db, actor, sellerId);

    const existing = await db.product.findFirst({ where: { id: productId, sellerId, status: { in: [...MANAGEABLE] } }, select: { id: true, status: true } });
    if (!existing) throw new HttpError(404, "not_found", "Product not found");
    if (existing.status === "ARCHIVED") return json({ archived: true }, 200);
    if (!access.asStaff && (await countLiveReviews(db, productId)) > 0) throw new HttpError(409, "product_has_reviews", LOCKED_ARCHIVE);

    await db.$transaction(async (t) => {
      const tx = t as unknown as typeof db;
      await tx.product.update({ where: { id: productId }, data: { status: "ARCHIVED" } });
      await auditProductChange(tx, actor, access.asStaff, "product.status_change", productId, { sellerId, fields: [], from: existing.status, to: "ARCHIVED" });
    });
    return json({ archived: true }, 200);
  });
}
