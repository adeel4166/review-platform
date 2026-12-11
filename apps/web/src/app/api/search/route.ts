import { cloudinaryDeliveryUrl } from "@rp/core";
import { requireUser } from "@/server/session";
import { db } from "@/server/db";
import { handle, json } from "@/server/http";
import { everyWord, searchTerms } from "@/server/search-terms";

export const runtime = "nodejs";

function thumbFor(cloud: string | undefined, key: string | null | undefined, isVideo: boolean): string | null {
  if (!cloud || !key) return null;
  if (isVideo) {
    return `https://res.cloudinary.com/${cloud}/video/upload/c_fill,w_160,h_160,q_auto:good,f_jpg,so_1/${key.replace(/\.\w+$/, ".jpg")}`;
  }
  return cloudinaryDeliveryUrl(cloud, key);
}

/**
 * Universal Instagram-style Live Search API:
 * - GET /api/search?q=<query>&tab=all|people|posts|products|reviews
 * - When `q` is empty, returns discovery suggestions (suggested accounts + trending categories).
 * - When `q` >= 1 char, searches Accounts, Posts & Reels, Products, and Reviews in parallel.
 */
export async function GET(req: Request) {
  return handle(async () => {
    await requireUser(); // members only (the web soft wall keeps product pages public, not search)
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    const st = searchTerms(q);
    const tab = (url.searchParams.get("tab") ?? "all").toLowerCase();
    const limit = tab === "all" ? 5 : 20;
    const cloud = process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? process.env.CLOUDINARY_CLOUD_NAME?.trim() : undefined;

    if (!q) {
      const [suggested, categories] = await Promise.all([
        db.user.findMany({
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            handle: true,
            displayName: true,
            avatarKey: true,
            _count: { select: { socialPosts: { where: { status: "PUBLISHED" } }, reviews: { where: { status: "PUBLISHED" } } } } /* QA: only public content, same as the profile */,
          },
        }),
        db.category.findMany({
          orderBy: { position: "asc" },
          take: 6,
          select: { slug: true, name: true },
        }),
      ]);
      return json({
        q: "",
        suggestedPeople: suggested.map((u) => ({
          id: u.id,
          handle: u.handle,
          displayName: u.displayName,
          avatarUrl: thumbFor(cloud, u.avatarKey, false),
          postsCount: u._count.socialPosts,
          reviewsCount: u._count.reviews,
        })),
        categories,
        people: [],
        posts: [],
        products: [],
        reviews: [],
      });
    }

    const wantPeople = tab === "all" || tab === "people";
    const wantPosts = tab === "all" || tab === "posts";
    const wantProducts = tab === "all" || tab === "products";
    const wantReviews = tab === "all" || tab === "reviews";

    const [people, posts, products, reviews] = await Promise.all([
      wantPeople
        ? db.user.findMany({
            where: {
              status: "ACTIVE",
              OR: [{ handle: { contains: st.handle || st.text } }, { displayName: { contains: st.text } }],
            },
            take: limit,
            select: {
              id: true,
              handle: true,
              displayName: true,
              avatarKey: true,
              _count: { select: { socialPosts: { where: { status: "PUBLISHED" } }, reviews: { where: { status: "PUBLISHED" } } } } /* QA: only public content, same as the profile */,
            },
          })
        : Promise.resolve([]),
      wantPosts
        ? db.socialPost.findMany({
            where: {
              status: "PUBLISHED",
              author: { status: "ACTIVE" },
              OR: [
                { caption: { contains: st.text } },
                { author: { handle: { contains: st.handle || st.text } } },
                { author: { displayName: { contains: st.text } } },
              ],
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: limit,
            select: {
              id: true,
              kind: true,
              caption: true,
              mediaKey: true,
              likesCount: true,
              commentsCount: true,
              author: { select: { handle: true, displayName: true } },
            },
          })
        : Promise.resolve([]),
      wantProducts
        ? db.product.findMany({
            where: {
              status: "ACTIVE",
              ...everyWord(st.words, (w) => [{ name: { contains: w } }, { brandName: { contains: w } }, { category: { name: { contains: w } } }]),
            },
            orderBy: [{ reviewCount: "desc" }, { id: "desc" }],
            take: limit,
            select: {
              id: true,
              slug: true,
              name: true,
              brandName: true,
              ratingAverage: true,
              reviewCount: true,
              category: { select: { name: true } },
            },
          })
        : Promise.resolve([]),
      wantReviews
        ? db.review.findMany({
            where: {
              status: "PUBLISHED",
              OR: [{ title: { contains: st.text } }, { body: { contains: st.text } }],
            },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: limit,
            select: {
              id: true,
              title: true,
              rating: true,
              author: { select: { handle: true } },
              product: { select: { slug: true, name: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    return json({
      q,
      people: people.map((u) => ({
        id: u.id,
        handle: u.handle,
        displayName: u.displayName,
        avatarUrl: thumbFor(cloud, u.avatarKey, false),
        postsCount: u._count.socialPosts,
        reviewsCount: u._count.reviews,
      })),
      posts: posts.map((p) => ({
        id: p.id,
        kind: p.kind,
        caption: p.caption,
        thumbUrl: thumbFor(cloud, p.mediaKey, p.kind === "REEL"),
        likesCount: p.likesCount,
        commentsCount: p.commentsCount,
        authorHandle: p.author.handle,
      })),
      products: products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        brandName: p.brandName,
        category: p.category.name,
        ratingAverage: Number(p.ratingAverage),
        reviewCount: p.reviewCount,
      })),
      reviews: reviews.map((r) => ({
        id: r.id,
        title: r.title,
        rating: r.rating,
        authorHandle: r.author.handle,
        productSlug: r.product.slug,
        productName: r.product.name,
      })),
    });
  });
}
