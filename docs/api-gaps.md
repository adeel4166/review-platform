# API gap audit (Flutter screens vs maujooda backend)

Tareekh: 2026-12-09. Method: `apps/web/src/app/api/**/route.ts` ke methods ko plan ke T20–T41 se milaya. Code nahi chalaya; sirf routes aur kuch helpers padhe.
Naya endpoint sirf additive GET (faisla). POST/PATCH wale gap neeche alag likhe hain, un par user ki ijazat chahiye.

## Screens jin ke liye API pehle se mukammal hai

| Task | Endpoints |
|---|---|
| T20 Auth | NextAuth `/api/auth/csrf` + credentials, `auth/register`, `auth/2fa/verify`, `auth/2fa/recovery`, `auth/password-reset/{request,confirm}`, `auth/verify-email{,/resend,/status}` |
| T21 Feed | `feed`, `posts/[id]/like`, `posts/[id]/bookmark`, `follows` PUT / `follows/[id]` DELETE |
| T22 Post detail | `posts/[id]`, `posts/[id]/comments` GET/POST, `comments/[commentId]` DELETE, report routes |
| T23 Reels | `feed?filter=media`, `users/[handle]/posts?type=reels` |
| T24 Create | `posts` POST (form fields + media), `media/[id]/confirm` |
| T25 Products | `products` (filters), `products/[id]`, `products/[id]/images`, `products/[id]/context`, `products/[id]/go` |
| T26 Reviews | `products/[id]/reviews` GET/POST, `reviews/[id]` PATCH/DELETE, `reviews/[id]/{media,vote,reports,translate,revisions}` |
| T27 Search | `search` |
| T28 Profile | `users/[handle]` + `/followers` `/following` `/reviews` `/posts`, `me/profile` GET/PATCH, `me/profile-media`, `blocks/[userId]`, `me/blocks` |
| T29 Notifications | `me/notifications`, `me/notifications/read`, `me/notification-preferences`, `me/bookmarks` |
| T30–T32 | `products/[id]/questions` (+answers, reports), `compare`, `reviews/[id]/proofs`, `proofs/[id]/{files,submit}` |
| T33 Account | `account/2fa` + `totp/enrol` `totp/confirm` `disable` `recovery-codes/regenerate`, `auth/step-up`, `account/sessions/revoke-others`, `account/export`, `account` DELETE |
| T34 Appeals | `appeals` POST, `appeals/[id]` GET/DELETE, `me/reports`, `me/submissions` (decisions), `notices` POST |
| T35 Seller hub | `me/business`, `sellers/[sellerId]` (+analytics), `sellers/[sellerId]/{products,replies,invitations,claims,members,ownership-transfers}`, `reviews/[id]/reply`, `replies/[id]` |

## Gaps

> **G1 aur G2 HO GAYE (2026-12-09):** `GET /api/categories` → `{ categories:[{id,slug,name,count}] }` (public, 200 tak, `server/home-stats.ts`). `GET /api/reviews/[id]` → `{ review:{id,productId,rating,title,body,status,currentVersion,publishedVersion,incentive,createdAt,updatedAt,product:{slug,name},editable} }`, sirf author ko (baqi 404); edit PATCH mein `expectedVersion = currentVersion` bhejein (`server/reviews.ts getOwnReview`). Review mein pros/cons field nahi hai. Tests: `server/mobile-gaps.test.ts`.

### G1. Category list (chhota, additive GET) — T25 se pehle
Products filter chips ke liye poori category list chahiye. Abhi sirf web server component `listCategoryCounts(db, 12)` (`/products` page) use karta hai; `/api/home` sirf top 8 deta hai.
**Fix:** `GET /api/categories` → `{ categories:[{slug,name,count}] }`, helper `listCategoryCounts` ko reuse karke. 1 route + 1 test.

### G2. Apni review ka mawad edit ke liye — T26
`reviews/[id]` mein sirf PATCH/DELETE hain. `me/submissions` mein title/rating hai par body, pros/cons nahi; `products/[id]/context` sirf `existingReviewId` deta hai. Edit form bharne ke liye review ka poora content chahiye.
**Fix (additive GET):** `GET /api/reviews/[id]` (sirf author ko; baqi 404) ya `me/submissions` mein body/pros/cons add. T26 se pehle chunein. Pehle check karein ke `GET /api/products/[id]/reviews` apni review (viewer) ko poora return karta hai ya nahi: agar haan to gap nahi.

### G3. Turnstile captcha — HAL (user: production mein band hai)
**Faisla (2026-12-09):** Turnstile production mein band hai aur `captchaToken` schema mein optional hai, to app token nahi bhejegi. Agar kabhi on kiya gaya to neeche ke Option 1 (WebView) lagana parega.

Purani tafseel:
`verifyTurnstile` 4 routes par hai: `auth/register`, `posts` POST, `products/[id]/reviews` POST, `notices` POST. Ye sirf tab on hota hai jab `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` set hon (dev/CI mein band). Production mein on hua to mobile ko `captcha_failed` milega.
**Options (backend ka koi change nahi pehle option mein):**
1. App mein Turnstile ko WebView mein dikhana (Cloudflare WebView support karta hai) aur token `captchaToken` field mein bhejna. Site key ke hostname allow-list mein app ka WebView origin (ya apna domain par chhota `/captcha` page) chahiye.
2. Mobile ke liye alag attestation (Play Integrity) + backend bypass: backend change, POST-side security, bina ijazat nahi.
**Faisla user ka:** production mein Turnstile on hai ya nahi? Agar band to koi masla nahi.

### G4. Push notifications — Phase E (T40), pehle se plan mein
`POST /api/me/devices` + `DevicePushToken` model + worker FCM. Naya POST + migration: ijazat chahiye (plan mein pehle se hai).

### G5. Google login — Phase E (T41), pehle se plan mein
Abhi sirf credentials provider. Google ID-token exchange endpoint chahiye. Backend change; ijazat chahiye.

## Web par bhi nahi hain (mobile par bhi nahi banayenge jab tak user na kahe)

- **Apni post delete/edit:** `posts/[id]` par sirf GET hai; web UI mein bhi koi delete nahi, sirf comment delete. Play UGC policy ke liye zaroori nahi (report + block hain), par users expect karte hain. Optional `DELETE /api/posts/[id]`.
- **Password change (logged in):** koi route nahi; sirf forgot/reset flow. App mein "Change password" = reset email bhejna.
- **Active sessions ki list:** JWT hai, list nahi; sirf `revoke-others`.
- **User profile report:** reports sirf post/comment/review/Q&A/reply par. User/profile ke liye generic `notices` POST (DSA) use ho sakta hai.

## Agla qadam

G1 aur G2 chhote additive GETs hain: T25/T26 se pehle ek chhote task mein kar dein (Sonnet kafi). G3 par user ka jawab chahiye (production Turnstile on?).
