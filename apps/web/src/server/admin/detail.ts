import type { Db } from "../db";
import { mediaUrlFor } from "../feed";

/** What the superadmin sees on a user's or seller's page: the content itself (not just counts) and the penalty history. */

const LIMIT = 30;
const reviewSelect = {
  id: true, rating: true, title: true, body: true, status: true, createdAt: true,
  author: { select: { id: true, displayName: true, handle: true } },
  product: { select: { name: true, slug: true } },
} as const;
const actionSelect = { id: true, type: true, status: true, reasonCode: true, publicReason: true, startsAt: true, endsAt: true } as const;

export async function getUserContent(db: Db, userId: string) {
  const [avatar, reviews, posts, comments, actions] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { avatarKey: true } }),
    db.review.findMany({ where: { authorId: userId }, orderBy: { createdAt: "desc" }, take: LIMIT, select: reviewSelect }),
    db.socialPost.findMany({ where: { authorId: userId }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { id: true, kind: true, caption: true, mediaKey: true, status: true, createdAt: true, likesCount: true, commentsCount: true } }),
    db.socialPostComment.findMany({ where: { authorId: userId }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { id: true, body: true, status: true, createdAt: true, postId: true } }),
    db.enforcementAction.findMany({ where: { subjectUserId: userId }, orderBy: { createdAt: "desc" }, take: LIMIT, select: actionSelect }),
  ]);
  return {
    avatarUrl: mediaUrlFor(avatar?.avatarKey),
    reviews, comments, actions,
    posts: posts.map(({ mediaKey, ...p }) => ({ ...p, mediaUrl: mediaUrlFor(mediaKey) })),
  };
}

export async function getSellerDetail(db: Db, sellerId: string) {
  const seller = await db.seller.findUnique({
    where: { id: sellerId },
    select: {
      id: true, slug: true, name: true, description: true, websiteUrl: true, countryCode: true, status: true, trustBand: true, verifiedDomain: true,
      plan: true, planUntil: true, warningText: true, warningAt: true, contactEmail: true, contactPhone: true, whatsapp: true, createdAt: true,
      _count: { select: { products: true, members: true } },
    },
  });
  if (!seller) return null;
  const [members, products, reviews, replies, actions] = await Promise.all([
    db.sellerMember.findMany({ where: { sellerId }, select: { role: true, user: { select: { id: true, displayName: true, handle: true, email: true, status: true } } } }),
    db.product.findMany({ where: { sellerId }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { id: true, name: true, slug: true, status: true, createdAt: true, outboundClicks: true, _count: { select: { reviews: true } } } }),
    db.review.findMany({ where: { product: { sellerId } }, orderBy: { createdAt: "desc" }, take: LIMIT, select: reviewSelect }),
    db.sellerReply.findMany({ where: { sellerId }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { id: true, body: true, status: true, createdAt: true, reviewId: true } }),
    db.enforcementAction.findMany({ where: { subjectSellerId: sellerId }, orderBy: { createdAt: "desc" }, take: LIMIT, select: actionSelect }),
  ]);
  return { seller, members, products, reviews, replies, actions };
}

/** Every penalty on the platform, newest first, with who it was given to. */
export async function listEnforcement(db: Db) {
  return db.enforcementAction.findMany({
    orderBy: { createdAt: "desc" }, take: 100,
    select: {
      ...actionSelect,
      subjectUser: { select: { id: true, displayName: true, handle: true } },
      subjectSeller: { select: { id: true, name: true, slug: true } },
    },
  });
}

/** Name/email lookup for the "who is this penalty for" picker. */
export async function findTargets(db: Db, kind: "user" | "seller", term: string) {
  if (kind === "seller") {
    const rows = await db.seller.findMany({ where: { OR: [{ name: { contains: term } }, { slug: { contains: term.toLowerCase() } }] }, take: 8, select: { id: true, name: true, slug: true } });
    return rows.map((r) => ({ id: r.id, label: r.name, hint: r.slug }));
  }
  const rows = await db.user.findMany({ where: { OR: [{ email: { contains: term } }, { handle: { contains: term.replace(/^@/, "").toLowerCase() } }, { displayName: { contains: term } }] }, take: 8, select: { id: true, displayName: true, email: true } });
  return rows.map((r) => ({ id: r.id, label: r.displayName, hint: r.email }));
}
