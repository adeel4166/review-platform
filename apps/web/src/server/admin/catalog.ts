import { z } from "zod";
import { aggregate, productImageUrl, systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { safeStoreUrl } from "../outbound";
import { getImageResolver } from "../storage";
import { optText, pageNo, staffAudit } from "./common";

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes").min(2).max(80);
export const categoryInput = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slug.optional(),
  parentId: z.string().min(1).max(64).nullable().optional(),
  position: z.coerce.number().int().min(0).max(9999).optional(),
}).strict();
export const categoryPatch = categoryInput.partial().strict();
export const categoryDeleteInput = z.object({ moveTo: z.string().min(1).max(64).optional() }).strict();

export const slugify = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

/** Category tree (flat, ordered) with how many products each holds. */
export async function listCategories(db: Db) {
  const [cats, counts] = await Promise.all([
    db.category.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, slug: true, name: true, parentId: true, position: true } }),
    db.product.groupBy({ by: ["categoryId"], where: { status: { in: ["ACTIVE", "PENDING"] } }, _count: { _all: true } }),
  ]);
  const n = new Map(counts.map((c) => [c.categoryId, c._count._all]));
  return cats.map((c) => ({ ...c, products: n.get(c.id) ?? 0 }));
}

/** True if making `parentId` the parent of `id` would create a loop. */
export function wouldCycle(cats: readonly { id: string; parentId: string | null }[], id: string, parentId: string | null | undefined) {
  const parent = new Map(cats.map((c) => [c.id, c.parentId]));
  for (let p = parentId ?? null, hops = 0; p && hops < 100; p = parent.get(p) ?? null, hops++) if (p === id) return true;
  return false;
}

const p2002 = (e: unknown) => (e as { code?: string })?.code === "P2002";

export async function createCategory(db: Db, actor: Actor, input: z.infer<typeof categoryInput>) {
  const s = input.slug ?? slugify(input.name);
  if (s.length < 2) throw new HttpError(400, "validation_error", "Give the category a slug");
  if (input.parentId && !(await db.category.findUnique({ where: { id: input.parentId }, select: { id: true } }))) throw new HttpError(404, "not_found", "Parent category not found");
  try {
    const c = await db.category.create({ data: { name: input.name, slug: s, parentId: input.parentId ?? null, position: input.position ?? 0 }, select: { id: true, slug: true } });
    await db.auditLog.create({ data: staffAudit(actor, "category.create", "Category", c.id, { name: input.name, slug: s }) });
    return c;
  } catch (e) {
    if (p2002(e)) throw new HttpError(409, "slug_taken", "That slug is already used");
    throw e;
  }
}

export async function updateCategory(db: Db, actor: Actor, id: string, input: z.infer<typeof categoryPatch>) {
  const cats = await db.category.findMany({ select: { id: true, parentId: true } });
  if (!cats.some((c) => c.id === id)) throw new HttpError(404, "not_found", "Category not found");
  if (input.parentId !== undefined && input.parentId !== null) {
    if (!cats.some((c) => c.id === input.parentId)) throw new HttpError(404, "not_found", "Parent category not found");
    if (input.parentId === id || wouldCycle(cats, id, input.parentId)) throw new HttpError(409, "category_cycle", "A category cannot sit inside itself");
  }
  try {
    await db.category.update({ where: { id }, data: { ...input } });
  } catch (e) {
    if (p2002(e)) throw new HttpError(409, "slug_taken", "That slug is already used");
    throw e;
  }
  await db.auditLog.create({ data: staffAudit(actor, "category.update", "Category", id, input) });
  return { id };
}

/** Delete an empty category, or move its products to `moveTo` first. Categories with sub-categories must be emptied first. */
export async function deleteCategory(db: Db, actor: Actor, id: string, input: z.infer<typeof categoryDeleteInput>) {
  const c = await db.category.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!c) throw new HttpError(404, "not_found", "Category not found");
  if (await db.category.count({ where: { parentId: id } })) throw new HttpError(409, "category_has_children", "Move or delete its sub-categories first");
  const products = await db.product.count({ where: { categoryId: id } });
  if (products && !input.moveTo) throw new HttpError(409, "category_not_empty", "This category still has products: choose where to move them");
  if (input.moveTo === id) throw new HttpError(400, "validation_error", "Choose a different category");
  if (input.moveTo && !(await db.category.findUnique({ where: { id: input.moveTo }, select: { id: true } }))) throw new HttpError(404, "not_found", "Target category not found");
  await db.$transaction(async (tx) => {
    if (products) await tx.product.updateMany({ where: { categoryId: id }, data: { categoryId: input.moveTo! } });
    await tx.category.delete({ where: { id } });
    await tx.auditLog.create({ data: staffAudit(actor, "category.delete", "Category", id, { name: c.name, movedProducts: products, moveTo: input.moveTo ?? null }) });
  });
  return { deleted: true, movedProducts: products };
}

export const productSearchQuery = z.object({
  q: optText(160),
  status: z.enum(["PENDING", "ACTIVE", "MERGED", "ARCHIVED", "REMOVED"]).optional().catch(undefined),
  page: pageNo,
});
export const productPatch = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  brandName: z.string().trim().max(120).nullable().optional(),
  categoryId: z.string().min(1).max(64).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED", "REMOVED"]).optional(),
  /** Buy link (any public store page); null clears it. The Amazon affiliate tag is added at click time, not saved here. */
  purchaseUrl: z.string().trim().max(500).nullable().optional(),
  priceLabel: z.string().trim().max(40).nullable().optional(),
  reason: z.string().trim().min(3).max(500),
}).strict();
export const productDeleteInput = z.object({ reason: z.string().trim().min(3).max(500) }).strict();
export const productMergeInput = z.object({ targetId: z.string().min(1).max(64), reason: z.string().trim().min(3).max(500) }).strict();
const PAGE = 50;

export async function searchProducts(db: Db, q: z.infer<typeof productSearchQuery>) {
  const where = {
    AND: [
      q.q ? { OR: [{ id: q.q }, { slug: { contains: q.q.toLowerCase() } }, { name: { contains: q.q } }, { brandName: { contains: q.q } }, { gtin: q.q }] } : {},
      q.status ? { status: q.status } : {},
    ],
  };
  const [items, total] = await Promise.all([
    db.product.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * PAGE, take: PAGE,
      select: { id: true, slug: true, name: true, brandName: true, purchaseUrl: true, priceLabel: true, status: true, mergedIntoId: true, reviewCount: true, ratingAverage: true, categoryId: true, createdAt: true, category: { select: { name: true } }, seller: { select: { name: true, slug: true } }, images: { orderBy: [{ isPrimary: "desc" }, { position: "asc" }], take: 1, select: { publicId: true, format: true } } },
    }),
    db.product.count({ where }),
  ]);
  const resolver = getImageResolver();
  return {
    items: items.map(({ images, ...p }) => ({
      ...p,
      ratingAverage: p.ratingAverage === null ? null : Number(p.ratingAverage),
      imageUrl: images[0]?.publicId ? productImageUrl(images[0].publicId, images[0].format ?? "webp", resolver) : null,
    })),
    total,
    page: q.page,
    pageSize: PAGE,
  };
}

export async function updateProduct(db: Db, actor: Actor, id: string, input: z.infer<typeof productPatch>, now = systemClock.now()) {
  const p = await db.product.findUnique({ where: { id }, select: { status: true, name: true, categoryId: true, purchaseUrl: true, priceLabel: true } });
  if (!p) throw new HttpError(404, "not_found", "Product not found");
  if (p.status === "MERGED") throw new HttpError(409, "product_merged", "A merged product cannot be edited; edit the product it was merged into");
  if (input.categoryId && !(await db.category.findUnique({ where: { id: input.categoryId }, select: { id: true } }))) throw new HttpError(404, "not_found", "Category not found");
  const { reason, purchaseUrl, priceLabel, ...rest } = input;
  const data: Record<string, unknown> = { ...rest };
  if (purchaseUrl !== undefined) {
    const clean = purchaseUrl ? safeStoreUrl(purchaseUrl) : null;
    if (purchaseUrl && !clean) throw new HttpError(400, "invalid_url", "Enter the full public address of the store page, e.g. https://www.amazon.com/dp/... (no short links, IP addresses or private sites).");
    data.purchaseUrl = clean;
  }
  if (priceLabel !== undefined) {
    data.priceLabel = priceLabel || null;
    data.priceUpdatedAt = priceLabel ? now : null;
  }
  await db.$transaction([
    db.product.update({ where: { id }, data: { ...data, ...(rest.status && rest.status !== "ACTIVE" ? { sponsoredUntil: null } : {}) } }),
    db.auditLog.create({ data: staffAudit(actor, "product.admin_edit", "Product", id, { before: { name: p.name, status: p.status, categoryId: p.categoryId, purchaseUrl: p.purchaseUrl, priceLabel: p.priceLabel }, change: data as never, reason }) }),
  ]);
  return { id };
}

/**
 * Permanently delete a product that has no reviews or ownership claims (a wrong or test listing). Its photos and review summary go
 * with it. Anything with history must be taken down with status REMOVED instead, so reviews are never lost.
 */
export async function deleteProduct(db: Db, actor: Actor, id: string, input: z.infer<typeof productDeleteInput>) {
  const p = await db.product.findUnique({ where: { id }, select: { id: true, name: true, slug: true, status: true, purchaseUrl: true } });
  if (!p) throw new HttpError(404, "not_found", "Product not found");
  const [reviews, claims, merged] = await Promise.all([
    db.review.count({ where: { productId: id } }),
    db.sellerOwnershipClaim.count({ where: { productId: id } }),
    db.product.count({ where: { mergedIntoId: id } }),
  ]);
  if (reviews || claims || merged) throw new HttpError(409, "product_has_history", "This product has reviews, claims or merged duplicates. Set its status to REMOVED instead of deleting it.");
  try {
    await db.$transaction(async (tx) => {
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.productReviewSummary.deleteMany({ where: { productId: id } });
      await tx.product.delete({ where: { id } });
      await tx.auditLog.create({ data: staffAudit(actor, "product.delete", "Product", id, { name: p.name, slug: p.slug, status: p.status, purchaseUrl: p.purchaseUrl, reason: input.reason }) });
    });
  } catch (e) {
    if ((e as { code?: string })?.code === "P2003") throw new HttpError(409, "product_has_history", "Other records still point to this product. Set its status to REMOVED instead of deleting it.");
    throw e;
  }
  return { deleted: true };
}

type AggTx = Pick<Db, "review" | "product">;
/** Recompute a product's rating cache from its reviews (same rule as the worker). */
export async function recomputeAggregate(tx: AggTx, productId: string, now = systemClock.now()) {
  const reviews = await tx.review.findMany({ where: { productId }, select: { rating: true, status: true, verifiedPurchaseAt: true, aggregateExcludedAt: true } });
  const a = aggregate(reviews);
  await tx.product.update({
    where: { id: productId },
    data: { ...a, reviewCount: reviews.filter((r) => r.status === "PUBLISHED").length, aggregateComputedAt: now },
  });
}

/**
 * Merge a duplicate product into the real one. Reviews move over, except where the same author already reviewed the target
 * (one review per author per product): those stay on the duplicate. The duplicate becomes MERGED and its page redirects.
 */
export async function mergeProducts(db: Db, actor: Actor, sourceId: string, input: z.infer<typeof productMergeInput>, now = systemClock.now()) {
  if (sourceId === input.targetId) throw new HttpError(400, "validation_error", "Choose a different product to merge into");
  const [src, dst] = await Promise.all([
    db.product.findUnique({ where: { id: sourceId }, select: { id: true, status: true, name: true } }),
    db.product.findUnique({ where: { id: input.targetId }, select: { id: true, status: true, name: true, mergedIntoId: true } }),
  ]);
  if (!src || !dst) throw new HttpError(404, "not_found", "Product not found");
  if (src.status === "MERGED") throw new HttpError(409, "product_merged", "This product was already merged");
  if (dst.status !== "ACTIVE") throw new HttpError(409, "target_not_active", "Merge into a live (ACTIVE) product");
  try {
    return await db.$transaction(async (tx) => {
      const [mine, theirs] = await Promise.all([
        tx.review.findMany({ where: { productId: sourceId }, select: { id: true, authorId: true } }),
        tx.review.findMany({ where: { productId: input.targetId }, select: { authorId: true } }),
      ]);
      const taken = new Set(theirs.map((r) => r.authorId));
      const movable = mine.filter((r) => !taken.has(r.authorId)).map((r) => r.id);
      if (movable.length) await tx.review.updateMany({ where: { id: { in: movable } }, data: { productId: input.targetId } });
      await tx.product.update({ where: { id: sourceId }, data: { status: "MERGED", mergedIntoId: input.targetId, sponsoredUntil: null } });
      // Older duplicates that pointed at the source now point at the target, so redirects never chain.
      await tx.product.updateMany({ where: { mergedIntoId: sourceId }, data: { mergedIntoId: input.targetId } });
      await recomputeAggregate(tx, input.targetId, now);
      await recomputeAggregate(tx, sourceId, now);
      await tx.auditLog.create({ data: staffAudit(actor, "product.merge", "Product", sourceId, { into: input.targetId, moved: movable.length, kept: mine.length - movable.length, reason: input.reason }) });
      return { moved: movable.length, kept: mine.length - movable.length };
    });
  } catch (e) {
    if (p2002(e)) throw new HttpError(409, "merge_conflict", "Some reviews could not be moved (duplicate invite link). Remove them first.");
    throw e;
  }
}
