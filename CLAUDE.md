# CLAUDE.md: Review Platform (backend + web)

User se Roman Urdu mein baat karein. Jawab chhote rakhein.

## Abhi kya chal raha hai (har task ke baad update karein)

- **Android app alag project hai:** `C:\Users\ASAD\Downloads\review-platform-mobile` (Flutter). Uska plan, status aur task list wahan `CLAUDE.md` aur `docs/FLUTTER_ANDROID_PLAN.md` mein hai. Is repo mein mobile ka koi code nahi.
- **Backend ka mobile kaam mukammal (Phase A T10–T16 + G1/G2).** Naye endpoints (sab additive GET): `/api/feed`, `/api/posts/[id]`, `/api/me/bookmarks`, `/api/me/submissions`, `/api/users/[handle]/posts`, `/api/home`, `/api/products/[id]/context`, `/api/sellers/[sellerId]` + `/analytics`, `/api/categories`, `/api/reviews/[id]` (author-only). T34/T35: `/api/decisions/[id]`, `/api/me/sellers`. F1: public `/api/sellers/by-slug/[slug]` (deploy baqi). F3: `apps/web/public/.well-known/assetlinks.json` (Android App Links, debug-key SHA-256; deploy baqi). T28: `/api/users/[handle]` mein additive `id/avatarUrl/coverUrl/viewer` (`server/profile-header.ts`). Helpers `src/server/{feed,post-detail,my-library,profile-posts,home,product-context,seller-hub}.ts`; web pages bhi inhi ko use karte hain.
- **Shapes aur kamiyan:** `docs/api-mobile.md` aur `docs/api-gaps.md` (yahan source of truth; mobile repo mein copy hai, badlein to dono update karein).
- **T40/T41 ho gaye (user ki ijazat se):** push: migration `20270517000000_device_push_tokens`, `POST/DELETE /api/me/devices` (`server/devices.ts`), worker `push.ts` (FCM v1, env `FCM_*`). Google app login: credentials provider `google-mobile` (`server/google-mobile.ts`, env `AUTH_GOOGLE_MOBILE_AUDIENCES`). Deploy par migration chalani hogi; `docker-compose.vps.yml` web/worker-core ko naye env pass karta hai. **10 Dec 2026: GitHub `main` (237a239) live VPS par deploy, migration chal gayi, FCM_* `.env.vps` mein.** VPS ke paas 3 local commits hain jo GitHub par nahi. Turnstile production mein band hai.
- **10 Dec 2026 (deploy baqi):** posts/reels foran publish (sirf LOW trust + AI flag PENDING; `initialSocialPostStatus`). Har review par verified/unverified label. Amazon affiliate tag redirect par (`AFFILIATE_AMAZON_TAGS`, `pricing.ts`). Google Product Ratings feed `/api/feeds/google-product-reviews?token=` (`GOOGLE_REVIEWS_FEED_TOKEN`).
- **11 Dec 2026: GitHub `main` af83400 push (deploy baqi). Paddle Billing** ne Stripe/Safepay ki jagah li: `server/billing/{paddle,service}.ts`, webhook `/api/webhooks/paddle`, `/api/sellers/[id]/billing` (+`/checkout`, `/cancel`), page `/seller/[id]/billing`, Paddle default payment link `/billing/pay` (`_ptxn`), env `PADDLE_*`, migration `20270601000000_paddle_billing`. Seller Hub ka subscription gate ab hat gaya (neeche Seller growth dekhein).
- **11 Dec 2026 (GitHub main 92cecb1 push ho gaya, deploy baqi): Login wall + profile setup.** Web soft wall (`components/auth/SoftWall.tsx`, layout; product/seller pages public, scroll ke baad popup); feed/posts/profiles/search pages + APIs login maangte hain. Naya account `/welcome` (`server/onboarding.ts`, `/api/me/onboarding`), middleware `pfc` claim se redirect. Migration `20270602000000_profile_onboarding` (purane users backfill complete).
- **11 Dec 2026 (GitHub main 92cecb1 push ho gaya, deploy baqi): Admin console.** Grouped sidebar (`components/admin/AdminShell.tsx`) + naye pages `/admin` (dashboard), `users`(+`[id]`), `sellers` (public consumer warning), `fraud`, `audit` (+CSV), `team`, `billing`, `categories`, `products` (edit/merge), `announcements` (in-app+push), `settings` (banner, sign-ups, post approval), `transparency`. Logic `server/admin/*.ts`, APIs `/api/admin/{users,sellers/[id]/warning,categories,products,announcements,settings,audit/export,transparency}` (`admin-authz.test` matrix mein). Migration `20270603000000_admin_console`. Admin UI sirf English.
- **11 Dec 2026 (GitHub main 92cecb1 push ho gaya, deploy baqi): Seller growth.** Seller basic tools ab Free (sirf AI draft, CSV export, trends, zyada requests Pro: `assertSellerPro`). Naye review ka alert `SELLER_NEW_REVIEW` (worker `seller-growth.ts`), review requests email/CSV/WhatsApp + 1 reminder (`server/seller-requests.ts`), inbox filters/templates/dispute/AI draft (`server/seller-inbox.ts`, hub `?view=reviews`), pages `/seller/[id]/{requests,widgets,profile}`, embed `/embed/sellers/[slug]`, public page par contact + "Replies fast" + JSON-LD. Migration `20270604000000_seller_growth`. QR code: `qrcode` package, `GET /api/sellers/[sellerId]/products/[productId]/qr` (SVG, requests page ka QR tab).
- **11 Dec 2026 (GitHub main 92cecb1 push ho gaya, deploy baqi): Amazon import fix + AI verdict.** Publish 500 ke rastay band (photo fail skip, 502 `media_upload_failed`, P2002 → 409, `handle()` ab code+message log karta hai). Scraper: saaf description (spec rows → specs), reviews + histogram. `server/product-import/insight.ts`: AI buyer verdict (BUY/CONSIDER/AVOID, rules fallback), signed `externalToken`; Product `external*` columns (migration `20270605000000_product_external_insight`), `BuyerVerdictCard` web+app. Form: GTIN/model, kai photos, quality score (`server/product-listing.ts`). App: verdict card, inbox/requests/profile tabs (`seller_growth_screens.dart`); QR sirf web.
- **11 Dec 2026 (GitHub main e887cb8 push, deploy baqi): 500 diagnosis.** `handle()` ab Prisma errors ko saaf jawab deta hai (P2021/P2022 → 503 `db_outdated`, P2000/P2002/P2003...), har 500 par `ref` (log mein `grep <ref>`). Rule verdict score kam ratings par neutral ki taraf (`ruleScore`). Live publish 500 ki asal wajah: DB CHECK `chk_media_public_bucket` (PUBLIC sirf virus-scanned); product photo ab `PRIVATE` bucket (GitHub 54eacae, deploy baqi). Review photo (`api/posts` REVIEW) ab worker scan raste par (`server/review-media.ts`: ingest `in/r-*` + `media.uploaded`), PUBLIC sirf review publish par; author ko `/account/submissions` par CHECKING/READY/LIVE/FAILED chips + auto-refresh; app `OwnMediaStatusList` khud poll karti hai (GitHub b191978, deploy baqi).
- **11 Dec 2026 (GitHub 7b0ad8d, deploy baqi): Guest login buttons kam.** Home par sirf hero CTA (`LoginPromptCard` hata, mobile par trending), sidebar mein sirf "Sign in" (soft), guest ke liye "Become a Seller" soft; `wall.login` ab "Sign in".
- **11 Dec 2026 (GitHub 7b0ad8d, deploy baqi): 2FA page redesign.** `/login/2fa` ab `AuthSplitLayout` mein, 6 digit boxes (ek asli input), timer bar, recovery card (`TwoFactorChallenge.tsx`, keys `tf.page.*`, `tf.challenge.trouble`). Local preview: root `.claude/launch.json` (nakli dev env).
- **11 Dec 2026 (GitHub 7b0ad8d, deploy baqi): Write-a-review redesign.** Web `ReviewForm.tsx` numbered cards (stars+word, title/body counter, pros/cons, drag-drop photos, disclosure cards, sticky submit) + page sidebar (product card, tips). App `write_review_screen.dart` same (pros/cons `features/products/pros_cons.dart`, web format), app 2FA digit boxes + timer. Keys `form.*` (lead/rating.word/tips...).
- **11 Dec 2026 (GitHub 316cd2a, deploy baqi): QA Batch 1.** C1/C2: default moderation config (`core/moderation/default-config.ts`, migration `20270606000000_default_moderation_config` sirf jab koi ACTIVE na ho) + akele admin ka bootstrap (`bootstrapModerationConfig`, `/api/admin/config/moderation/bootstrap`, banner approvals + dashboard). C3: `validHistogram` (total ~100% + rating se match), purana galat data read par chhupta. C5: `/products?verified=1` (VERIFIED seller). Search: `server/search-terms.ts` (LIKE escape, @handle, har lafz AND + brand/category).
- **11 Dec 2026 (push baqi): QA Batch 2.** Product page par author ko apna unpublished review + status (`#your-review`), buy box mein "Your review" link (`existingReview`). `reviewDisplayStatus` (HIDDEN + open case = PENDING) My Reviews/API mein. Pending sawal author ko "Only you can see this" (`listQuestions(db,id,viewerId)`). Search counts sirf PUBLISHED. Create Post review: rating default 0, product pre-select nahi, inline field errors (`failFields`). Staff: sidebar badges (`getQueueCounts`), worker daily 09:00 UTC `queues_waiting` alert (`maintenance/queue-stale.ts`, SECURITY_ALERT_EMAIL). Baqi: external purchase proof upload (alag kaam).
- **11 Dec 2026 (push baqi): QA Batch 3.** Session root layout se seed (`SessionSeed` in `lib/use-session-user.ts`, sidebar jump/extra fetch khatam); bell poll 45s + hidden tab par band. `?page=` range se bahar to last page par redirect. English singular (`1 review`) `i18n/format.ts` mein ek jagah. Compare: spec rows merge (`server/compare-specs.ts`), `?diff=1` sirf farq, 0 reviews par "No ratings yet". Admin tab title template + noindex. Baqi: Home/Shop visual redesign (alag kaam).
- **Naya public GET route** `two-factor-gate.test.ts` ki `PUBLIC` list mein add karein (warna AZ-009 fail).
- **Test tip:** vitest mock mein `vi.fn<(a: unknown) => Promise<T>>(async () => x)` likhein, taake `mock.calls[0]` typecheck ho aur lint ka unused-arg error na aaye.
- **Test tip 2:** jis helper ki import chain `auth`/`db` tak jaye, uske test mein `vi.mock("@/server/auth", ...)` aur `vi.mock("@/server/db", () => ({ db: {} }))` lagayein (billing/paddle.test jaisa), warna "next/server" module error aata hai.
- **CI (12 Dec):** `home.smoke.test` ab `@/server/auth` mock karta hai (layout session seed karta hai); asli failure tha, noise nahi. gitleaks: `.gitleaks.toml` mein Paddle price-id allowlist. **14 Dec (main 3ffbf10, CI run #98: `qa` pass, `e2e` mein kai tests 2 min timeout se fail, `lighthouse` fail):** product page bundle 180.6 → 160.9 KB (`OwnerToolsLazy`, histogram bar CSS se, motion hata). Baqi: lighthouse LCP ~3.8s (limit 2.5), e2e 30 min timeout. CI Playwright install se pehle Microsoft apt source hataya jata hai (403 fix, kaam kar gaya). **e2e kabhi pass nahi hua** (98 runs, 0 success): seeded admin par 2FA nahi (staff routes 403), naye test users `/welcome` par redirect (onboarding), kuch tests purane (AUTH-003 409 maangta hai, register 202 deta hai). Local e2e nahi chal sakta (MySQL/Redis/MinIO/docker nahi). **Fix (push baqi, CI par test nahi hua):** `e2e/global-setup.ts` (admin 2FA), `registerUser` profile mukammal karta hai, CI mein Mailpit service, `globalTimeout` 22 min. Baqi ho sakta hai: media specs (CI mein ClamAV nahi).
- **20 Dec 2026 (push baqi, deploy baqi): Admin bulk import + affiliate tags.** `/admin/bulk-import` (ASIN/link list ya .csv → har product ka draft + quality score → edit → publish seller ke naam par; `server/product-import/bulk.ts`, `POST /api/admin/product-import/bulk`, `skipQuota`; publish purani `/api/sellers/[id]/products` se). `/admin/affiliate`: tag per Amazon storefront add/change/delete (`server/admin/affiliate.ts`, `site_settings` key `affiliate_tags`, koi migration nahi; priority admin > Import settings partnerTags > env `AFFILIATE_AMAZON_TAGS`; tag click par lagta hai, link mein save nahi hota). `/admin/products`: Buy link + tag status column, edit link/price, Delete (sirf bina reviews, step-up). Pehle `withAffiliateTag(url, await effectiveAffiliateTags(db))` use karein.
- **20 Dec 2026 (push baqi): Phase 0, alag panels.** `/admin` aur `/seller` ab public `AppShell` (sidebar/header/footer/bottom bar) ke bagair (`isChromeless` in `components/shell/nav.ts`). Seller Studio: `app/seller/layout.tsx` (`StudioTopBar`) + `app/seller/[id]/layout.tsx` (`SellerSidebar`, sab `/seller/[id]/*` pages par); hub page ki purani inline sidebar hata di. Admin top strip mein "Back to site". Keys `studio.*`. **Phase 4 (push baqi):** Admin top bar (page title, user search → `/admin/users?q=`, waiting pill, Back to site; `AdminShell.tsx`) aur dashboard par 14-din charts Sign-ups/Reviews/Posts (`TrendCard.tsx`, `dailyCounts` in `server/admin/dashboard.ts`). Agla: Phase 5 Android app (switch, do bottom bar sets, login wall naram; APK sirf pooch kar). **Phase 3 (poora, pushed ee58a4e):** Review ka ek hi raasta: Create > Review > "Catalog product" ab product chunte hi `/products/[slug]/review` kholta hai (composer ka alag catalog form hata), composer mein sirf External review (catalog ke bahar) bacha. Bell mein filter chips All/Unread/Social/Shop (`NotificationCenter.tsx`). Key `create.catalog.hint` sirf en. Purana note:  Social `/` se Shop cheezein hatin (feed ki highlights strip, right rail ke Topics/Trending; ab sirf Suggested creators; guest ke liye rail nahi). Search pehle se ek page hai (scoped tabs). Baqi: Create "Review" vs product write-review (composer mein EXTERNAL_REVIEW sirf wahin hai, faisla chahiye), bell filter chips. **Phase 2 (pushed 55fa49f): Social | Shop switch.** Top bar `ModeSwitch` (`components/shell/{mode.ts,ModeSwitch.tsx}`; mode URL se, shared pages par localStorage `rp-mode`), `NAV_ITEMS.mode` + `itemsForMode` (sidebar, menu sheet), `MobileBottomNav` mode ke hisaab se. Naya public `/shop` (search, categories, top/verified/new rows). Guest `/` ab public feed dikhata hai (hero + `SocialFeed`). Keys `mode.*`, `shop.*` sirf en. Baqi: guest feed/profile/post APIs aur app ki login wall, Social ke andar Shop links (highlights strip) hatana (Phase 3). **Phase 1 (pushed e879220):** Studio overview mein "Set up your business" checklist (`server/seller-checklist.ts`), "Needs attention", "Latest reviews" (`components/seller/studio/OverviewCards.tsx`); Products panel overview se hata (sirf Products view mein). Keys `studio.check/attn/recent.*` sirf en mein (baqi zabanen English fallback). Agla: mode switch (Social | Shop, guest dono dekhe), dedup. Browser par check nahi hua (local DB nahi).
- **Known noise (Windows):** `m4-gate`/`m6-gate` ke 10 failures (path bug); `pnpm typecheck` script `/dev/null` par fail. Direct `tsc -p .` chalayein.

## Token bachane ke qaide

1. **Ek session mein ek task.** Task ID se shuru karein. Task ke baad `/clear`.
2. **Sirf wahi files padhein jo task mein likhi hain.** Grep ko hamesha `path` aur `glob` ke saath chalayein. Puri file tab padhein jab edit karni ho.
3. **In ko mat padhein jab tak task na kahe:**
   - `docs/adr/`, `docs/qa/`, `docs/security/`, `design/hifi/`, `design/wireframes/`
   - `apps/web/e2e/`, `packages/db/prisma/migrations/`, `pnpm-lock.yaml`
   - `*.test.ts(x)`
4. **Pattern copy karein, dobara research nahi.** Backend GET endpoint: `app/api/feed/route.ts` + `server/feed.ts` + `server/feed.test.ts` jaisa. Page ki query `server/*.ts` helper mein nikalein, page aur route dono usi ko call karein, aur test mein fake db use karein.
5. **Tests sirf us hisse ke chalayein:** `pnpm --filter @rp/web exec vitest run <file>`. Full suite sirf phase ke aakhir mein.
6. **Task khatam:** upar wala status 1–2 lines mein update karein. Lambi summary nahi.

## Project map

pnpm monorepo, Node 20+, TypeScript.

- `apps/web`: Next.js 15 App Router.
  - UI: `src/app` (pages).
  - REST: `src/app/api/**/route.ts`.
  - Business logic: `src/server/*.ts`.
  - Components: `src/components`.
  - Translations: `src/i18n` (en/fr/it/de/ur).
- `apps/worker`: BullMQ jobs (email, media, moderation, trust, notifications).
- `packages/core`: pure domain logic (moderation, trust, AI, mail, Cloudinary).
- `packages/db`: Prisma schema (`prisma/schema.prisma`, MySQL 8).
- `design/tokens.json`: design ka single source of truth (colours, radius, type, motion). Mobile repo iski copy leta hai (`tool/sync-from-web.cjs`); tokens ya i18n badlein to mobile mein sync + generators chalane honge.

## Backend conventions (naya endpoint likhte waqt)

```ts
export async function GET(req: Request) {
  return handle(async () => {                 // @/server/http: errors -> { error: { code, message } }
    const actor = await requireUser();        // @/server/session (requireModerator/requireAdmin bhi)
    // validation: zod (src/server/validation.ts); db: @/server/db; rate limit: @/server/ratelimit
    return json({ ... });
  });
}
```

- **Mutating JSON:** `readJson(req)` use karein. Is mein CSRF origin check aur `Content-Type: application/json` ki shart hai.
- **Auth:** NextAuth v5, JWT cookie (`src/server/auth.ts`). Mobile isi cookie ko use karta hai: `/api/auth/csrf`, phir `/api/auth/callback/credentials`.
- **Error codes jo mobile handle karti hai:** `unauthenticated`, `second_factor_pending`, `validation_error`, `captcha_failed`, `cross_origin`, rate limit (429).
- **Mobile ke liye naye endpoints sirf additive (read-only GET) hon.** Web ka behaviour na badlein.

## Commands

Windows/PowerShell: `pnpm dev` aur `.sh` scripts bash maangte hain. `pnpm` globally install nahi hai, is liye har command mein `npx pnpm@9.15.0 ...` likhein (`node_modules` install ho chuke hain).

Prisma `select` ko `as const` mein na rakhein, kyunke readonly `orderBy` type error deta hai. Select ko `findMany` ke andar inline likhein.

- **Web dev:** `pnpm --filter @rp/web exec next dev`
- **Typecheck:** `pnpm --filter @rp/web exec tsc -p .`
- **Web tests:** `pnpm --filter @rp/web exec vitest run <path>`. Windows par ~15 purane failures known hain; sirf naye failures dekhein.
- **Prisma client:** `pnpm db:generate`
