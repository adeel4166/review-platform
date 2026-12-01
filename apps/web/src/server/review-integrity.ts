import { HttpError } from "./http";

/** Narrow reader so routes, services and tests can all pass their own client. */
interface Reader {
  sellerMember: { findFirst(args: { where: { sellerId: string; userId: string }; select: { userId: true } }): Promise<{ userId: string } | null> };
}

/**
 * Conflict-of-interest guard for reviews (FTC 16 CFR 465.4 insider reviews): nobody may review a product they listed or whose
 * seller they belong to (any member role). Every review entry point calls this, so the rule cannot drift between routes.
 */
export async function assertNotProductInsider(db: Reader, userId: string, product: { sellerId: string | null; createdById?: string | null }) {
  if (product.createdById && product.createdById === userId) {
    throw new HttpError(403, "seller_self_review", "You cannot review a product you listed");
  }
  if (!product.sellerId) return;
  const member = await db.sellerMember.findFirst({ where: { sellerId: product.sellerId, userId }, select: { userId: true } });
  if (member) throw new HttpError(403, "seller_self_review", "Sellers cannot review their own products");
}
