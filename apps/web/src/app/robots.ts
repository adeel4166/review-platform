import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/seo";

/** Public catalogue, reviews, profiles and info pages are crawlable; private, staff and transactional pages are not. */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [{
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/account", "/seller/", "/create", "/bookmarks", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/invitations", "/ownership-transfers", "/claims", "/appeals", "/decisions", "/search"],
    }],
    ...(base ? { sitemap: `${base}/sitemap.xml`, host: base } : {}),
  };
}
