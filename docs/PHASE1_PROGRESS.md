# Phase 1: Clean, role-based flow, progress log

Living handoff file (same rules as docs/PHASE0_PROGRESS.md). Read this first when resuming. Nothing committed yet.
Verify with: `cd apps/web && npx tsc -p .`, `npx eslint apps/web/src` (repo root), `pnpm --filter @rp/web exec vitest run`
(12 known Windows-path failures in m4-gate / m6-gate / two-factor-gate are pre-existing). Browser: preview "web" (port 3100),
demo accounts `demo.{user,seller,moderator,admin}@demo.example`, password = DEMO_PASSWORD in gitignored apps/web/.env.local.

| # | Item | Status | Notes |
|---|------|--------|-------|
| A1 | Nav per role: Seller Hub only for business members; "Become a Seller" only for non-sellers / logged-out; Create Post signed-in only; Trust & Compare out of main nav (footer keeps them) | done | `nav.ts` (`seller` flag), `AppSidebar.tsx`, `MobileMenuSheet.tsx`, NEW `app/api/me/business/route.ts`, NEW `lib/use-is-seller.ts` |
| A2 | Footer: "For sellers" -> /sellers/new, "Appeals" -> /account/submissions (no dead end) | done | `SiteFooter.tsx` |
| A3 | Trust page internal "pending legal review" note removed | done | `trust/verified-purchases/page.tsx`, `en.ts` |
| A4 | Logged-out home: public landing + feed instead of a login wall | done | `HomeGate.tsx`: GuestHero + public SocialFeed (media/reviews filters, no Following) + Topics/Trending widgets; `app/page.tsx` Suspense fallback = HomeSkeleton; `SocialFeed.tsx` quick-create only when signed in |
| B1 | "Write a review" hidden when the viewer can't review (own business / already reviewed) | done | `products/[slug]/page.tsx` canReview/isInsider (+ insider note), `products/[slug]/review/page.tsx` blocks form; `en.ts` product.insiderNote |
| B2 | Review success screen prompts proof of purchase | done | `ReviewForm.tsx` proof prompt -> `#your-review` anchor on product page; `en.ts` form.pending.proof* |
| C1 | Forgot password flow | done | NEW `server/password-reset.ts` (+test, 6), `app/api/auth/password-reset/{request,confirm}`, `app/forgot-password`, `app/reset-password`, `components/PasswordResetForms.tsx`, login link in `AuthForm.tsx`, `limitPasswordReset` in ratelimit.ts; enum PASSWORD_RESET + migration `20270508000000_password_reset` (applied locally); core mail template `password_reset`; worker `sendPasswordResetEmail` + outbox map + processor. Needs worker+mail running to actually send. NOTE: prisma generate hit EPERM (dev server holds DLL) - restart dev server. |
| C2 | Email verify should not force a new password | kept by design | T-02 anti-takeover (email-verification.ts): verify sets the password. Copy rewritten to explain why; success shows a Sign in button (`VerifyEmailForm.tsx`, `en.ts`). |
| C3 | Settings hub (/account) | done | Settings = `/account/profile` hub: + "Blocked accounts" (NEW `app/account/blocked`, `components/account/BlockedUsersList.tsx`), "Download my data" (/api/account/export), clearer seller rows; NEW `components/profile/BlockButton.tsx` on other members' profiles (`u/[handle]/page.tsx`); sidebar menu "Settings" |
| C4 | Email banner hides after verify | done | `components/seller/EmailVerificationBanner.tsx` re-checks on focus/visibility |
| D1 | "My Reviews" page shows real reviews + status | done | `account/submissions/page.tsx`: "My reviews" list with plain status badges + verified tag, moderation decisions below |
| D2 | Notifications without links get links | done | `NotificationCenter.tsx` notifHref fallbacks (own content -> /account/submissions, claims -> /seller, security -> 2FA page) |
| E1 | Raw error text / error digest hidden from users | done | `server/http.ts` friendlyValidationMessage (keeps custom schema messages, else "Please check the X field"); `app/error.tsx` digest labelled as support reference |
| E2 | Missing loading states | done | NEW loading.tsx for `u/[handle]`, `p/[id]`, `search`, `account`, `create` |

## Verification (2026-12-01)
- tsc clean (web, worker, core); eslint clean (web, worker, core src).
- Tests: web 857 passed / 12 known failures; core 690/690; worker 375 passed / 5 failures in entrypoint-spawn, live01 and
  proof-PDF tests that do not touch the changed email/outbox/processor code (Windows/env related).
- Browser (local, demo seed): guest home (hero, public feed, trimmed sidebar); seller nav (Seller Hub, no Become a Seller);
  insider note + no review button on own product; forgot-password request 202 for real and unknown email (same body);
  full reset via /reset-password (token simulated in DB since worker/mail not running) -> success, link single-use (400 on reuse);
  My reviews, Blocked accounts (block from profile -> listed -> unblock), Download my data row.
- Local DB: migration 20270508000000_password_reset applied; demo.user password reset to the same DEMO_PASSWORD value.

## Not done in Phase 1 (candidates for later)
- Seller naming/route consolidation (/seller vs /sellers/*, "Brand Hub" wording on /sellers/new) and moving hardcoded strings
  (CreatePostComposer, SellerProductsPanel, CommandPalette, nav labels) into i18n: wide, low-risk refactor, best done on its own.
- Password reset email needs the worker + a mail provider running to actually send.
