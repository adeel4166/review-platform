# Mobile API (naye read-only GET endpoints)

Flutter models inhi shapes se banenge. Sab additive hain; web ka behaviour nahi badla. Helpers `apps/web/src/server/` mein hain.

## Common

- **Auth:** NextAuth JWT cookie (`/api/auth/csrf` phir `/api/auth/callback/credentials`). "Optional" ka matlab: login ke baghair bhi chalta hai, login ho to `viewer` fields bhar jaate hain.
- **Error body:** `{ "error": { "code", "message" } }`. Codes: `unauthenticated` (401), `validation_error` (400), `not_found` (404), `second_factor_pending`, rate limit (429).
- **Dates:** ISO string (`createdAt`), ya epoch ms jahan `before`/`nextBefore` cursor ho.
- **Media URLs:** server resolve karke poora URL deta hai (`mediaUrl`, `thumbUrl`); app ko kuch banana nahi.
- **Private endpoints** `Cache-Control: private, no-store` dete hain.

## Endpoints

| Endpoint | Auth | Source |
|---|---|---|
| `GET /api/feed?filter=all\|following\|media\|reviews&before=<ms>` | optional: guest ko bhi (published hi); `following` ke liye zaroori | `server/feed.ts` |
| `GET /api/posts/[id]` | zaroori | `server/post-detail.ts` |
| `GET /api/me/bookmarks` | zaroori | `server/my-library.ts` |
| `GET /api/me/submissions` | zaroori | `server/my-library.ts` |
| `GET /api/users/[handle]/posts?type=posts\|reels` | zaroori | `server/profile-posts.ts` |
| `GET /api/home` | zaroori | `server/home.ts` |
| `GET /api/products/[id]/context` | optional | `server/product-context.ts` |
| `GET /api/sellers/[sellerId]` | zaroori, seller member/staff | `server/seller-hub.ts` |
| `GET /api/sellers/[sellerId]/analytics` | zaroori, seller member/staff | `server/seller-hub.ts` |
| `GET /api/categories` | public | `server/home-stats.ts` |
| `GET /api/reviews/[id]` | zaroori, sirf author | `server/reviews.ts` |
| `GET /api/decisions/[id]` | zaroori, sirf content ka author (warna 404) | `server/m6-ui.ts` (`getDecisionNotice`) |
| `GET /api/me/sellers` | zaroori | `server/seller-views.ts` (`listMySellers`) |
| `POST /api/me/devices` | zaroori | `server/devices.ts` (T40, FCM token register; body `{token, platform:"android", locale?}`) |
| `DELETE /api/me/devices` | zaroori | `server/devices.ts` (sign-out par `{token}`) |
| `POST /api/auth/callback/google-mobile` | public (Auth.js) | `server/google-mobile.ts` (T41; form `csrfToken`, `idToken`, `json=true`) |
| `GET /api/sellers/by-slug/[slug]` | public | `server/seller-views.ts` (`getPublicSeller`; brand page, 404 `not_found`; additive `warning: {text, since} \| null` = public consumer warning) |
| `GET /api/me/onboarding` | zaroori | `server/onboarding.ts` (`{handle, displayName, bio, avatarUrl, coverUrl, profileComplete}`) |
| `GET /api/me/onboarding/handle?handle=` | zaroori | `server/onboarding.ts` (`{handle, valid, available}`) |
| `POST /api/me/onboarding` | zaroori | `server/onboarding.ts` (`{displayName, handle, bio?}`; 409 `handle_taken` / `already_complete`; session cookie refresh) |

**Login wall (11 Dec 2026):** `/api/users/[handle]` (+`/reviews`, `/followers`, `/following`), `/api/posts/[id]/comments` GET aur `/api/search` ab login maangte hain (401). Session user mein `profileComplete` (false = naya account, app `/welcome` par bhejti hai).

## Response shapes

**Feed** (page size 15): `{ items: [{type:"POST", post} | {type:"REVIEW", review}], nextBefore }`. `nextBefore` null ho to aakhri page. `following` filter signed-out ko 401. Galat filter 400.

**Post detail:** `{ post: { id, kind, caption, mediaUrl, likesCount, commentsCount, createdAt, author, viewer:{liked, saved, followId, isOwn} } }`. Na milne par 404 `not_found`.

**Bookmarks:** `{ items: [{ id, kind, caption, mediaUrl, thumbUrl, likesCount, commentsCount, author }] }`.

**Submissions:** `{ reviews: [{ id, rating, title, status, verified, createdAt, product }], decisions: [{ id, title, kind, holdExpiresAt }] }`.

**Profile posts:** `{ items: [{ id, kind, caption, mediaUrl, thumbUrl, width, height, likesCount, commentsCount, createdAt }] }`. `type` galat ho to 400 `validation_error`. Profile header `/api/users/[handle]` (mobile ke liye additive fields: `id`, `avatarUrl`, `coverUrl`, `viewer:{signedIn,isSelf,followId,blocked}`; `server/profile-header.ts`), reviews tab `/api/users/[handle]/reviews`, saved tab `/api/me/bookmarks`.

**Home:** `{ categories: [{ id, slug, name, count }], trending: [product...], stats, suggestedCreators: [{ id, handle, displayName, postsCount, reviewsCount }] }`. `suggestedCreators` sirf login par bharta hai (5 tak, jinhe follow nahi kiya).

**Product context:** `{ seller: {name, slug} | null, storePlatform, price: {label, updatedAt}, buy: {path, isAmazon, affiliate} | null, viewer: {signedIn, canReview, existingReviewId, pendingReview} }`. Product ACTIVE na ho to 404. `buy.path` = `/api/products/<id>/go` (redirect). `GET /api/products/[id]` mein aiSummary, ratingHistogram, gallery pehle se hain.

**Seller hub:** `{ seller: {id, slug, name, status, verifiedDomain, verified}, role, canManage, canRemove, openClaim, members: [{userId, role, handle, displayName}], invitations: [{id, email, role, expiresAt}], products: [{id, slug, name, description, categoryName, status, ratingAverage, reviewCount, purchaseUrl, storePlatform, priceLabel, outboundClicks, thumbUrl, createdAt}] (100 tak), reviews: [{id, rating, title, body, publishedAt, verifiedPurchaseAt, author:{handle, displayName}, product:{slug, name}}] (30 tak), kpis: {products, clicks, reviews, averageRating|null}, starCounts: [{star, count}] (5..1), amazonImport }`. Member/staff ke ilawa sab ko 404 (seller ka wajood nahi batata).

**Seller analytics:** `{ seller: {id, name}, plan: "FREE"|"PRO", planUntil|null, planRequested, isOwner, totals: {products, reviews, averageRating|null, verifiedShare|null, clicks}, daily: [{day, clicks, reviews}] | null, perProduct: [{id, name, slug, status, rating, reviews, reviews30, clicks, clicks30}] | null }`. `daily` / `perProduct` sirf Pro par, warna null. Reviews mein `verificationMethod` + `invited` bhi aate hain ("verified kaise hua" label).

**Billing (Paddle):** bina active subscription seller APIs (`/api/sellers/[id]`, `/analytics`, products, replies, team) `402 subscription_required` dete hain. App `SubscriptionRequiredView` dikhati hai aur `${APP_URL}/seller/[id]/billing` phone ke browser mein kholti hai (payment hamesha web par). `GET /api/sellers/[id]/billing` -> `{ seller, active, accessUntil, isOwner, subscription: {status, planType, currentPeriodEnd, cancelAt, lastPaidAt} | null }`.

**Categories:** `{ categories: [{ id, slug, name, count }] }` (200 tak, count = ACTIVE products, bade pehle). `GET /api/products?category=<slug>` ke saath filter.

**Decision notice:** `{ id, title|null, product:{name,slug}|null, kind, source, notReviewedInTime, publicReason|null, decidedAt, holdExpiresAt, appealableUntil, canAppeal, appealClosed, strike, appealId|null, appealStatus|null }`. Wahi data jo web `/decisions/[id]` dikhata hai.

**My sellers:** `{ sellers: [{ id, name, slug, status, closedAt, role }] }` (band sellers nahi).

**Push (T40):** `POST /api/me/devices` -> `{ ok: true }` (10 devices tak; token dusre user ka ho to is user par move). Worker `push.ts` har 15s naye notifications (15 min se purane nahi) FCM HTTP v1 se bhejta hai: `notification {title, body}` (en/ur, token ke locale se) + `data {notificationId, type, entityType?, entityId?}`. IN_APP preference band ho to push nahi. Env `FCM_PROJECT_ID/FCM_CLIENT_EMAIL/FCM_PRIVATE_KEY`; khali = push band. Migration `20270517000000_device_push_tokens` (`device_push_tokens` table + `notifications.pushedAt`, purani rows pushed mark).

**Google login (T41):** app `google_sign_in` se ID token leti hai (serverClientId = `AUTH_GOOGLE_ID`), phir credentials jaisa flow: `/api/auth/csrf` -> `POST /api/auth/callback/google-mobile` -> `/api/auth/session`. Token RS256 (Google JWKS), iss, aud (`AUTH_GOOGLE_ID` + `AUTH_GOOGLE_MOBILE_AUDIENCES`), exp check; phir web wala `resolveGoogleUser`. 2FA wala user `second_factor_pending` paata hai.

**Own review:** `{ review: { id, productId, rating, title, body, status, currentVersion, publishedVersion, incentive, createdAt, updatedAt, product:{slug,name}, editable } }`. Edit: `PATCH /api/reviews/[id]` with `expectedVersion: currentVersion` (409 `version_conflict` par dobara load karein). `editable` false ho to REJECTED/REMOVED.

## Testing note

Vitest (T16): 69 files mein se 67 pass. `m4-gate` (2) aur `m6-gate` (8) ke 10 failures Windows path bug lagte hain (m6 mein `C:\C:\...` doubled path; m4 mein route files ka khali read); git na hone ki wajah se purani baseline se verify nahi kiya. `two-factor-gate` ke 5 failures mere naye public routes ki wajah se the, `PUBLIC` list mein add karke theek kiye. `pnpm typecheck` script Windows par `/dev/null` se fail hota hai; direct `tsc -p .` chalayein (web aur worker 0 errors).

**Public seller:** `{ seller: { id, slug, name, description, websiteUrl, status, verifiedDomain, products: [{ id, slug, name }] } }`. `verifiedDomain` sirf VERIFIED seller ke liye; `Cache-Control: no-store`.

## Seller growth (11 Dec 2026)

Sab endpoints login maangte hain; seller ke member (ya admin) ke ilawa sab ko 404. Mutating calls JSON + same-origin (`readJson`).

- **Free plan:** Seller Hub, products, replies, team aur analytics totals ab **muft** (402 `subscription_required` hat gaya). Pro (active Paddle subscription) sirf: AI reply draft, reviews CSV export, 30-day trends, zyada request limit. Pro gate ka error `402 pro_required`.
- **Naye review ka alert:** notification type `SELLER_NEW_REVIEW` (in-app + push + email), `data { rating, productName, productSlug, sellerId }`, entity `Review`. Worker har minute check karta hai; seller ke har member ko (review author ke ilawa) ek baar.
- `GET /api/sellers/[sellerId]/inbox?filter=all|unreplied|low|verified|disputed&productId=&page=` -> `{ items: [{ id, rating, title, body, publishedAt, verified, invited, author:{handle,displayName}, product:{id,slug,name}, reply:{id,status,body}|null, dispute:{status}|null }], page, pageSize, total, counts:{unreplied,low} }`. Reply ke liye purana `POST /api/reviews/[id]/reply`.
- `GET|POST /api/sellers/[sellerId]/reply-templates` (`{title, body}`, 20 tak, `{name}` `{product}` placeholders), `DELETE .../reply-templates/[templateId]`.
- `POST /api/sellers/[sellerId]/reviews/[reviewId]/reply-draft` (Pro, body `{}`) -> `{ draft }`; 503 `ai_unavailable`. Kuch post nahi hota.
- `POST /api/sellers/[sellerId]/reviews/[reviewId]/dispute` `{ reason (report reason), details (10–900) }` -> 202. Owner/manager; aam report ban jata hai; 30 din mein 20 tak (429 `dispute_limit`). `GET .../disputes` -> `{ items: [{ id, reason, status, createdAt, resolvedAt, review }] }`.
- `GET /api/sellers/[sellerId]/review-requests?page=` -> `{ items:[{ id, channel, email(masked), customerName, product, status: QUEUED|SENT|REMINDED|REVIEWED|CREATED, createdAt }], stats:{requests30,reviews30,conversion}, plan, limits:{email,link}, used:{email,link} }`.
- `POST /api/sellers/[sellerId]/review-requests` owner/manager: `{ channel:"EMAIL", productId, recipients:[{email,name?}] (1–500) }` ya `{ channel:"LINK", productId, count (1–50), name? }` -> `{ created, skipped, links:[{id,url,whatsapp}] }`. Har request ka apna signed invite link (60 din); email worker bhejta hai, 5 din baad ek reminder. Same email + product 30 din mein dobara skip. Limit (30 din): Free 50 email/300 link, Pro 1000/3000 (429 `request_limit`).
- `GET|PATCH /api/sellers/[sellerId]/profile` `{ description, websiteUrl, contactEmail, contactPhone, whatsapp }` (khali string = hatao; PATCH owner/manager).
- `GET /api/sellers/[sellerId]/reviews/export` (Pro) CSV.
- `GET /api/sellers/[sellerId]/analytics` mein additive: `response { reviews90, replied, rate, medianHours, fastResponder }`, `requests { last30, reviews30, conversion }`.
- Public by-slug seller mein additive `contact { email, phone, whatsapp }`.
- Widgets (web): `/embed/sellers/[slug]?style=badge|carousel` (iframe).
- Migration `20270604000000_seller_growth` (enum `SELLER_NEW_REVIEW`, `review_requests`, `seller_reply_templates`, sellers contact columns). Worker redeploy zaroori (alerts, request email, reminders).
- `GET /api/sellers/[sellerId]/products/[productId]/qr[?download=1]` members only: SVG QR code of `/products/[slug]/review` (no invite token, so not labelled "invited"). Package `qrcode`.

## Amazon rating + AI buyer verdict (11 Dec 2026)

- `GET /api/products/[id]` mein additive `external: { source, url, rating, ratingCount, histogram:{"1".."5": percent}|null, insight|null, fetchedAt } | null` aur `gtin`, `mpn`.
  `insight = { verdict: BUY|CONSIDER|AVOID, score (1-10), summary, pros[], cons[], whoFor|null, confidence: LOW|MEDIUM|HIGH, reviewsRead, provider: GEMINI|GROQ|RULES, generatedAt }`. Server banata hai, seller edit nahi kar sakta; label "platform ne likha" zaroori.
- Amazon import draft (`POST /api/sellers/[id]/products/import`) mein additive `external` (same shape) aur `externalToken` (HMAC signed, 6 ghante). Publish (`POST /api/sellers/[id]/products`, multipart) mein `externalToken` wapas bhejein; server seller + ASIN (buy link) check karke save karta hai.
- Publish multipart: ab `image` kai dafa (8 tak), saath mein `importedImageUrls`; naye optional `gtin` (check digit valid, 409 `gtin_taken`), `mpn`. Naye errors: 502 `media_upload_failed` (koi photo save na ho saki), 409 `conflict`.
- `PATCH /api/sellers/[id]/products/[productId]` mein additive `gtin`, `mpn`, `specs` (30 tak). Buy link doosre ASIN par jaye to Amazon rating hat jati hai.
- Migration `20270605000000_product_external_insight`. Review text kabhi store/dikhaya nahi jata (sirf AI input).

## Review photo safety check (11 Dec 2026)

- `POST /api/posts` (`mode=REVIEW`) ab photo/video ko seedha public nahi karta: original private ingest bucket mein jata hai, worker ClamAV scan + metadata strip karta hai, review publish hone par PUBLIC hoti hai. Response: `mediaUrl` hamesha `null`, additive `mediaStatus: "CHECKING" | null`. (App ka catalog review `/api/reviews` + presigned upload pehle se isi raste par hai.)
- `GET /api/me/submissions` → `reviews[]` mein additive `media: [{ kind: IMAGE|VIDEO, state: CHECKING|READY|LIVE|FAILED }]` (URL kabhi nahi).

## Admin console (ADMIN / SUPER_ADMIN, 21 Dec 2026)

All under `/api/admin/*`, same session cookie. The session must be ADMIN or SUPER_ADMIN **with 2FA verified**; sensitive calls answer 401 `STEP_UP_REQUIRED` (confirm with `POST /api/auth/step-up`, retry). Lists are `{ items, total?, page?, pageSize? }`. New additive GETs for the app:

| GET | Returns |
| --- | --- |
| `/api/admin/dashboard` | `queues[{key,label,count,oldestHours}]`, `waiting`, `users`, `content`, `integrity`, `revenue`, `signups/reviewsDaily/postsDaily[{day,count}]` (14 days) |
| `/api/admin/users?q&status&staff=1&page` | user directory (50/page) |
| `/api/admin/users/[id]` | `getUserDetail` + `content` (reviews, posts, comments, actions) |
| `/api/admin/sellers?q&status&warned=1&page` | business directory |
| `/api/admin/sellers/[id]` | `seller, members, products, reviews, replies, actions` |
| `/api/admin/products?q&status&page` | catalog search |
| `/api/admin/categories` | `{ items }` with `products` count |
| `/api/admin/announcements` | `{ items }` |
| `/api/admin/reports` | `{ items }` reported reviews/replies (Keep = `moderation/[id]/dismiss-reports`, Delete = `moderation/[id]/remove`) |
| `/api/admin/fraud` | `sharedIps, bursts, newAccounts, voteRings, reportMisuse` |
| `/api/admin/billing?status&page` | subscriptions + `summary` |
| `/api/admin/enforcement` | `{ items }` penalties |
| `/api/admin/team?days=7\|30\|90` | staff activity |

Already existing and used by the app: `moderation` (+ `[id]`, approve/reject/remove/dismiss-reports), `social-moderation` (+`decide`), `appeals` (+claim/decide), `proofs`, `media`, `product-approvals`, `claims`, `approvals`, `audit`, `transparency` (CSV), `settings`, `store-search`, `affiliate-tags`, `trending`, `product-import/bulk`, `business-plans`, `users/[id]/{status,sessions/revoke,2fa-reset-requests,reply-restriction}`, `sellers/[id]/{warning,suspend,unsuspend,reply-restriction}`, `staff/[id]/roles`, `products/[id]{,/merge,/insight}`, `categories`.
