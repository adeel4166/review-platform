# Phase 0: Trust holes, progress log

Phase 0 status: DONE (all 10 items). Living handoff file. Any new chat continuing this work should read this first instead of re-auditing.
Update it after every step. Nothing here is committed yet (branch `feat/apexfans-theme`, all changes uncommitted).

## Ground rules (from the user)
- Change only what the item needs; no unrelated edits; keep ApexFans UI style.
- Use existing helpers: `HttpError`/`handle`/`json` (server/http.ts), `systemClock` (never `Date.now()`),
  `requireAdmin`/`requireModerator` (server/session.ts), `pageStaff` (server/page-auth.ts), `auditLog` rows.
- Verify with: `pnpm --filter @rp/web typecheck`, `pnpm --filter @rp/web lint`, `pnpm --filter @rp/web test`.
  12 failures in m4-gate / m6-gate / two-factor-gate tests are pre-existing (Windows path issue), not ours.

## Items

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Seller cannot review own product via `/products/[slug]/review` (`server/reviews.ts` createReview) | done | central helper, also used by `/api/posts` |
| 2 | `/api/posts` composer: no new catalog products / slug-attach bypass | done | composer review must pick an existing ACTIVE product |
| 3 | Archive/unarchive with reviews hides them; no audit | done | block when product has reviews (non-admin); audit all changes |
| 4 | Rename product after reviews | done | block name change when reviews exist (non-admin) |
| 5 | Seller products go live instantly even if seller UNVERIFIED/SUSPENDED | done | VERIFIED/staff -> ACTIVE, else PENDING; suspended/closed -> 403; admin queue `/admin/product-approvals` (approve/reject+reason, audited, COI check) |
| 6 | Product images stamped "scanned/approved" without review | done (Cloudinary path) | Worker pipeline (MinIO+ClamAV+worker) is not running in this setup, so uploads stay direct-to-Cloudinary but: real type checked from file bytes on every upload path (server/upload-checks.ts, 415 TYPE_MISMATCH); Cloudinary re-encodes everything; false `virusScannedAt`/`moderationClearedAt` stamps removed; `moderationClearedAt` set only by a human (admin approval, or verified seller/staff at creation); review media still only shows after the review is moderated. Real antivirus needs the worker deployed. |
| 7 | Verified label survives edits | no change needed | edits create a PENDING revision that is re-moderated; label is about the purchase, which is still verified |
| 8 | Dev/staging auto-publish via NODE_ENV | done | require explicit `DEV_AUTO_PUBLISH=true` |
| 9 | Moderators see admin console link but every page redirects | done | show console link only to admin/super_admin (pages + APIs are admin-only) |
| 10 | Any staff role bypasses seller checks without 2FA/audit | done | only admin + verified 2FA, audited |

## Files changed so far
- `docs/PHASE0_PROGRESS.md` (this file); `.env.example` (DEV_AUTO_PUBLISH note)
- NEW `server/review-integrity.ts` (assertNotProductInsider: seller member or product creator cannot review)
- `server/reviews.ts` createReview uses it; `lib/review-form.ts` + `i18n/en.ts` (`form.error.self_review`)
- `app/api/posts/route.ts`: review needs existing ACTIVE productId (no catalog creation), insider check before upload, DEV_AUTO_PUBLISH gate
- `app/create/page.tsx`: canCreateProduct=false
- NEW `server/seller-products.ts` (authorizeSellerProducts, initialProductStatus, countLiveReviews, auditProductChange); `server/sellers.ts` exports activeSuspensionWhere
- `app/api/sellers/[sellerId]/products/route.ts` (POST: guard, PENDING for unverified, audit), `[productId]/route.ts` (PATCH/DELETE: review lock, re-approval, audit), `import/route.ts` (guard)
- `app/api/posts/[id]/comments/[commentId]/route.ts`: staff delete needs 2FA + audit
- Admin entry only for admin/super_admin: `components/shell/AppSidebar.tsx`, `MobileMenuSheet.tsx`, `app/account/profile/page.tsx`, `app/admin/layout.tsx` (pageStaff), `nav.ts` comment
- `components/seller/SellerProductsPanel.tsx`: status labels, PENDING tab, error/approval notices, withdraw/restore

- NEW `server/product-approvals.ts`, `app/api/admin/product-approvals/route.ts` (GET), `.../[id]/decide/route.ts` (POST), `app/admin/product-approvals/page.tsx`, `components/admin/ProductApprovalsQueue.tsx`; AdminShell link + `staff.nav.productApprovals`; authz matrix + shell test updated
- NEW `server/phase0-integrity.test.ts` (13 tests)

## Verification (2026-12-01)
- tsc clean, eslint clean (whole apps/web/src), vitest: 849 passed, 12 failed = the known pre-existing Windows-path failures only.
- Browser-checked (local dev, port 3100, demo seed): archive lock message, rename lock 409, unverified seller -> PENDING
  ("Awaiting approval" badge/tab, Withdraw, public page 404), verified seller -> ACTIVE, seller cannot self-approve (409),
  self-review 403, composer new-product 400, admin queue lists/rejects-without-reason blocked/approves (product live, audit rows
  written), moderator sidebar has no Moderation link.
- Local test data added for this: demo seed (`DEMO_PASSWORD` in gitignored apps/web/.env.local), demo.seller made OWNER of
  demo_seller_3 (Maple & Moss, unverified), test products "Verification Test Lamp"/"Verified Shop Test Mug", demo.admin has TOTP enrolled.

- Item 6: NEW `server/upload-checks.ts`; `app/api/posts/route.ts` (3 upload branches), `app/api/sellers/[sellerId]/products/route.ts`, `server/product-approvals.ts` (clear images on approve); tests now 15 in phase0-integrity. Browser: fake PNG/MP4/JPEG all 415, no stray rows. Suite: 851 passed, same 12 known failures.

## Next
- Phase 1 (flow cleanup) from the plan. Optional infra: run MinIO + ClamAV + worker so uploads get a real antivirus scan.

## Open questions for the user
- Seller OWNER/MANAGER 2FA for product changes (platform spec AZ-008) is NOT enforced on these routes, to avoid locking out existing sellers. Decide later.
