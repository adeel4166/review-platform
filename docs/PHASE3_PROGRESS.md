# Phase 3: Growth, progress log

Living handoff file (same rules as the Phase 0-2 files). Read this first when resuming. Nothing committed.
Verify: `npx tsc -p apps/web`, `npx eslint apps/web/src` (root), `pnpm --filter @rp/web exec vitest run` (12 known failures).
Browser: preview "web" :3100, demo accounts `demo.{user,seller,admin}@demo.example`, DEMO_PASSWORD in gitignored apps/web/.env.local.

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | SEO base: sitemap.xml, robots.txt, default metadata + OpenGraph | done | NEW `server/seo.ts` (siteUrl from APP_URL, excerpt, jsonLd), `app/robots.ts` (private/transactional paths disallowed), `app/sitemap.ts` (static + categories + ACTIVE products + VERIFIED sellers); layout metadataBase/description/OpenGraph/Twitter; product page description + canonical + OG image; seller page title/description/canonical ("Business not found" for missing) |
| 2 | Product structured data (Product + AggregateRating + Review JSON-LD; Google rules: no undisclosed incentives) | done | Product JSON-LD (Product, Brand, AggregateRating, up to 5 Review) on product page; reviews with any incentive are excluded from markup; `m4-gate.test.ts` RPT-007 now allows only `dangerouslySetInnerHTML={{ __html: jsonLd(...) }}` |
| 3 | DB indexes for top/reviews sorts; product search index | done | `@@index([status, ratingAverage])`, `@@index([status, reviewCount])` + migration `20270510000000_product_sort_indexes` (applied locally). Full-text search index NOT added (needs Prisma fullTextIndex preview) -> follow-up |
| 4 | Home feed pagination ("Load more") | done | `SocialFeed` `before` cursor (15 per page, merged posts+reviews), "Load older posts" / "Newest" links; HomeGate + app/page pass `?before=` |
| 5 | Review invites: seller share link/QR; invited reviews labelled | done | `Review.invited` + migration `20270511000000_review_invited`; `/products/<slug>/review?invite=1` -> stored only for business products; "Invited by the business" chip on ReviewCard; seller panel "Invite" button copies the link. QR code not added (no QR library) -> follow-up |
| 6 | Embeddable review widget for sellers' own sites | done | NEW `app/embed/products/[slug]` (chromeless, noindex, read-only: rating, verified share, 3 latest reviews with verified/invited/incentive chips); only `/embed/` is framable (`security-headers.ts` isEmbedPath, test in `security.test.ts`); seller panel "Embed" button copies the iframe snippet |
| 7 | Urdu / Roman Urdu | not started | needs every string in i18n first (Phase 1 follow-up) |


## Verification (2026-12-01)
- tsc + eslint clean. Web tests: only the 12 known pre-existing failures (RPT-007 passes with the narrow JSON-LD allowance).
- Browser (local): robots.txt + sitemap.xml (66 URLs) served; product page has valid Product JSON-LD (aggregate 3.2/5, 5 reviews),
  og:title and canonical (uses APP_URL, localhost:3000 locally); /embed page: `frame-ancestors *`, no X-Frame-Options, no app chrome,
  widget renders; home shows "Load older posts" and page 2 shows "Newest"; invite review stored with invited=1 (PENDING).
- Local DB test data: demo.user wrote a PENDING invited review on "Verified Shop Test Mug".

## Follow-ups
- Product search full-text index; QR code for invite links; Urdu (after i18n extraction); product Q&A; "received as described" rating.
- Set APP_URL to the real domain in production so canonical/sitemap/OG URLs are correct.
