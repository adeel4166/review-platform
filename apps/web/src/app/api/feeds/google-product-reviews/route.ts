import { db } from "@/server/db";
import { buildGoogleReviewsFeed, feedTokenOk, loadFeedReviews } from "@/server/google-reviews-feed";
import { siteUrl } from "@/server/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Google Product Ratings feed for Merchant Center (scheduled fetch). The reviews are public anyway; the token only keeps this
 * heavy document from being crawled by anyone else. Unknown or missing token -> 404, so the feed's existence is not advertised.
 */
export async function GET(req: Request) {
  const origin = siteUrl();
  if (!origin || !feedTokenOk(new URL(req.url).searchParams.get("token"))) {
    return Response.json({ error: { code: "not_found", message: "Not found" } }, { status: 404 });
  }
  const xml = buildGoogleReviewsFeed(await loadFeedReviews(db), origin, "Review Platform");
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "private, max-age=3600", "X-Robots-Tag": "noindex" } });
}
