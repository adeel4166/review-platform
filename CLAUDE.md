# CLAUDE.md: Review Platform (backend + web)

User se Roman Urdu mein baat karein. Jawab chhote rakhein.

## Abhi kya chal raha hai (har task ke baad update karein)

- **Android app alag project hai:** `C:\Users\ASAD\Downloads\review-platform-mobile` (Flutter). Uska plan, status aur task list wahan `CLAUDE.md` aur `docs/FLUTTER_ANDROID_PLAN.md` mein hai. Is repo mein mobile ka koi code nahi.
- **Backend ka mobile kaam mukammal (Phase A T10–T16 + G1/G2).** Naye endpoints (sab additive GET): `/api/feed`, `/api/posts/[id]`, `/api/me/bookmarks`, `/api/me/submissions`, `/api/users/[handle]/posts`, `/api/home`, `/api/products/[id]/context`, `/api/sellers/[sellerId]` + `/analytics`, `/api/categories`, `/api/reviews/[id]` (author-only). T34/T35: `/api/decisions/[id]`, `/api/me/sellers`. F1: public `/api/sellers/by-slug/[slug]` (deploy baqi). F3: `apps/web/public/.well-known/assetlinks.json` (Android App Links, debug-key SHA-256; deploy baqi). T28: `/api/users/[handle]` mein additive `id/avatarUrl/coverUrl/viewer` (`server/profile-header.ts`). Helpers `src/server/{feed,post-detail,my-library,profile-posts,home,product-context,seller-hub}.ts`; web pages bhi inhi ko use karte hain.
- **Shapes aur kamiyan:** `docs/api-mobile.md` aur `docs/api-gaps.md` (yahan source of truth; mobile repo mein copy hai, badlein to dono update karein).
- **T40/T41 ho gaye (user ki ijazat se):** push: migration `20270517000000_device_push_tokens`, `POST/DELETE /api/me/devices` (`server/devices.ts`), worker `push.ts` (FCM v1, env `FCM_*`). Google app login: credentials provider `google-mobile` (`server/google-mobile.ts`, env `AUTH_GOOGLE_MOBILE_AUDIENCES`). Deploy par migration chalani hogi; `docker-compose.vps.yml` web/worker-core ko naye env pass karta hai. **10 Dec 2026: GitHub `main` (237a239) live VPS par deploy, migration chal gayi, FCM_* `.env.vps` mein.** VPS ke paas 3 local commits hain jo GitHub par nahi. Turnstile production mein band hai.
- **10 Dec 2026 (deploy baqi):** posts/reels foran publish (sirf LOW trust + AI flag PENDING; `initialSocialPostStatus`). Har review par verified/unverified label. Amazon affiliate tag redirect par (`AFFILIATE_AMAZON_TAGS`, `pricing.ts`). Google Product Ratings feed `/api/feeds/google-product-reviews?token=` (`GOOGLE_REVIEWS_FEED_TOKEN`).
- **11 Dec 2026 (deploy baqi): Paddle Billing** ne Stripe/Safepay ki jagah li: `server/billing/{paddle,service}.ts`, webhook `/api/webhooks/paddle`, `/api/sellers/[id]/billing` (+`/checkout`, `/cancel`), page `/seller/[id]/billing`, Paddle default payment link `/billing/pay` (`_ptxn`), env `PADDLE_*`, migration `20270601000000_paddle_billing`. Seller Hub + seller APIs sirf active subscription par (`assertSellerSubscribed`, 402); admins exempt.
- **Naya public GET route** `two-factor-gate.test.ts` ki `PUBLIC` list mein add karein (warna AZ-009 fail).
- **Test tip:** vitest mock mein `vi.fn<(a: unknown) => Promise<T>>(async () => x)` likhein, taake `mock.calls[0]` typecheck ho aur lint ka unused-arg error na aaye.
- **Test tip 2:** jis helper ki import chain `auth`/`db` tak jaye, uske test mein `vi.mock("@/server/auth", ...)` aur `vi.mock("@/server/db", () => ({ db: {} }))` lagayein (billing/paddle.test jaisa), warna "next/server" module error aata hai.
- **Known noise (Windows):** `home.smoke.test` ki "Cannot find module next/server" stderr; `m4-gate`/`m6-gate` ke 10 failures (path bug); `pnpm typecheck` script `/dev/null` par fail. Direct `tsc -p .` chalayein.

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
