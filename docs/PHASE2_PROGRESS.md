# Phase 2: Trust & legal compliance, progress log

Living handoff file (same rules as docs/PHASE0_PROGRESS.md / PHASE1_PROGRESS.md). Read this first when resuming. Nothing committed.
Verify: `cd apps/web && npx tsc -p .`, `npx eslint apps/web/src` (root), `pnpm --filter @rp/web exec vitest run` (12 known failures).
Browser: preview "web" :3100, demo accounts `demo.{user,seller,admin}@demo.example`, DEMO_PASSWORD in gitignored apps/web/.env.local.

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Affiliate disclosure next to buy links that carry a commission tag (FTC) | done | NEW `server/pricing.ts` (isAmazonLink, hasAffiliateTag, publicPrice); disclosure under Buy button when link has an Amazon `tag` (`products/[slug]/page.tsx`, `en.ts` product.affiliateDisclosure) |
| 2 | Price shown "as of <date>" (Amazon Associates: prices must be dated) | done | `Product.priceUpdatedAt` + migration `20270509000000_product_price_date` (applied locally, backfilled); set in seller POST/PATCH; Amazon links never show a stored price (listProducts/getProduct via publicPrice; product page "Check the current price on Amazon"); others show "Price as of <date> at <store>" |
| 3 | "How reviews are checked" page + link above every review list (EU Omnibus) | done | NEW `app/trust/how-reviews-work`, link next to rating histogram on product page, footer "How trust works" -> it |
| 4 | Incentive disclosure when writing a review + clear label on the review | done | `reviewInput.incentive` (validation.ts, INCENTIVE_VALUES moved above), createReview stores it on review + revision, ReviewForm select, ReviewCard per-type warning badge (`review.incentive.*`). Composer (/create) review path still has no incentive field. |
| 5 | Terms, Privacy, About, Help/FAQ, Contact pages + footer | done | NEW `components/StaticPage.tsx`, `app/{about,help,contact,terms,privacy}`; contact email from env SUPPORT_EMAIL (.env.example); footer links. Terms/Privacy text describes actual behaviour but NEEDS LAWYER REVIEW before launch. |
| 6 | Outbound buy links: host safety check + bot/duplicate click filter | done | NEW `server/outbound.ts` (safeStoreUrl: http(s) public domains only, no IPs/localhost/internal/shorteners/credentials/ports; isBotUserAgent); seller POST/PATCH use it; `/api/products/[id]/go` re-checks at redirect, skips bots, counts 1 click per IP/product/hour (`isFirstClick`, closed mode = in-process fallback when Redis down; `click-dedupe.test.ts`) |
| 7 | Block applies to comments / notifications; rate limits on comments & likes | done | `isBlockedEitherWay` in server/notifications.ts: notifyUser skips blocked pairs; comment POST + like refuse (403 blocked); comment list hides blocked users' comments; `limitComment` (10/min, 300/day), `limitReaction` (60/min, 2000/day) on like + bookmark |
| 8 | "External purchase" composer reviews: labelled unverified, go through moderation | done (label + rules) | Experience posts ("[n/5 · Store] …" captions) show "Unverified experience · not a checked product review" (`SocialPostActions.tsx`); posts/comments/experience text checked by NEW `server/content-rules.ts` (env MODERATION_BLOCKLIST / MODERATION_BAD_URL_HOSTS) before publishing. A real moderation queue for social posts needs new ModerationSubjectType values (schema + worker) -> follow-up. |
| 9 | Report button on seller replies (API exists) and posts/comments | partial | Seller replies: Report button on public replies (`ReportDialog target="reply"`, reply DTO now carries its own id; `seller-replies.test.ts` pin updated). Posts/comments reporting NOT done: needs new moderation subject types (schema, reports service, worker, admin queue) -> follow-up. |
| 10 | Deterministic moderation rules actually run in the worker | done | worker `moderation/prisma-store.ts` `ruleFlags()` (blocklist + bad hosts from env, same-product duplicate text by another author, BannedMediaHash) -> extraForceUnsure (human review, never auto-reject) for reviews and seller replies; `rule-flags.test.ts` (4) |
| 11 | Transparency page (live moderation numbers) | done | NEW `app/transparency/page.tsx` live counts (published, verified %, rejected/removed, last 90 days, proofs) |


## Verification (2026-12-01)
- tsc + eslint clean (web, worker). Web tests: all pass except the 12 known Windows-path failures. Worker: rule-flags 4/4, moderation 26/26.
- Browser (local): Amazon product hides stored price + shows commission disclosure; other store shows "Price as of <date>"; bit.ly link
  refused with plain message; "How reviews are checked" link; /about /help /contact /terms /privacy /transparency /trust/how-reviews-work
  all 200; review form has the incentive question; 3 clicks on a buy link counted once.
- Local DB: migration 20270509000000_product_price_date applied; test products "Amazon Disclosure Test Kettle", mug price "Rs 2,500".

## Follow-ups (not in Phase 2)
- Reporting + moderation queue for social posts and comments (new ModerationSubjectType values end to end).
- Incentive question in the /create composer review path.
- Terms and Privacy need a lawyer's review before launch (text describes actual behaviour, not legal advice).
