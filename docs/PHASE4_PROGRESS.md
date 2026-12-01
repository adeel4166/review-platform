# Phase 4: Revenue, progress log

Living handoff file (same rules as the Phase 0-3 files). Read this first when resuming. Nothing committed.
Verify: `npx tsc -p apps/web`, `npx eslint apps/web/src` (root), `pnpm --filter @rp/web exec vitest run` (12 known failures).
Browser: preview "web" :3100, demo accounts `demo.{user,seller,admin}@demo.example`, DEMO_PASSWORD in gitignored apps/web/.env.local.

Principle: money never changes reviews. No checkout/payments are built here (provider choice is the owner's: Stripe is not
available to Pakistani merchants; options include Paddle, Lemon Squeezy, Safepay, PayFast). Upgrades are requested in-app and
activated by an admin after manual payment until a provider is chosen.

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Business plans: `Seller.plan` FREE/PRO, upgrade request, admin activation (audited) | done | enum SellerPlan + `Seller.plan/planUntil/planRequestedAt` (migration `20270512000000_business_plans`); NEW `server/business-plans.ts` (effectivePlan lapses automatically, requestUpgrade OWNER-only, applyAdminPlanAction admin+2FA, audited); `POST /api/sellers/[sellerId]/plan-request`; `GET/POST /api/admin/business-plans` (in authz matrix); NEW `/admin/business-plans` (BusinessPlansAdmin.tsx) + AdminShell link |
| 2 | Pricing page for businesses | done | NEW `/business/pricing` (Free vs Pro; price from env PRO_PLAN_PRICE_LABEL, else "Request a quote"); footer "For sellers" -> pricing; sitemap |
| 3 | Daily click history + seller analytics (Free: totals; Pro: 30-day trends, per product) | done | `ProductClickDaily` table; go route records a day bucket after bot/repeat filtering (`recordClickDay`); NEW `/seller/[id]/analytics` (members only): totals for all, Pro = 30-day click/review chart + per-product table, Free = upgrade card with owner-only "Request Pro" (`PlanUpgradeButton.tsx`); dashboard sidebar link |
| 4 | Sponsored listings: admin-set, clearly labelled "Sponsored", never affects ratings/review order | done | `Product.sponsoredUntil`; admin sponsors live products of VERIFIED businesses for N days (0 = stop); `/products` page 1 (no search) shows max 2 in a separate "Sponsored · paid placement, not a ranking" row (`listSponsored` in server/products.ts) |


## Verification (2026-12-01)
- tsc + eslint clean; web tests 878 passed, only the 12 known failures; `business-plans.test.ts` (4) and authz matrix pass.
- Browser (local): seller sees Free analytics + Request Pro; request stored (202, planRequestedAt set); pricing page 200.
  Admin activation was simulated in SQL (demo admin's 2FA secret is not available to the test harness), then: Pro analytics shows
  30-day chart + per-product table; /products shows the labelled Sponsored row; hidden when searching.
- Local DB test state: demo_seller_0 is PRO for 30 days; "Amazon Disclosure Test Kettle" sponsored for 7 days.

## Payment provider decision (2026-12-01, research)
- Lemon Squeezy: OUT (closed new sign-ups 2026-11-16, shuts down 2027-03-31; its Stripe Managed Payments successor does not list Pakistan).
- Stripe / Stripe Managed Payments: OUT (Pakistan not a supported business location).
- Recommended primary: Safepay (Pakistani, SBP-licensed, PKR + local cards; Subscriptions API: plans via API, customer subscribes through
  hosted Safepay Checkout, renewals via signed webhooks; Node SDK, free sandbox). Confirm current licence/card support with Safepay.
- Recommended second (foreign businesses, USD/EUR, global tax handled as merchant of record): Paddle (Pakistan not on its unsupported-seller
  list; payout method + fee for Pakistan not stated publicly -> confirm with Paddle during onboarding).
- Build plan: provider-agnostic `billing` module (createCheckout, verifyWebhook, onPaid -> plan/planUntil, onCancelled), Safepay adapter first.
  Needs from owner: Safepay merchant account + sandbox API key/secret + webhook secret in env (never in chat or git).

## Safepay integration (built 2026-12-01, sandbox-ready, not yet run against a real Safepay account)
- Schema: `BillingSubscription` (our `reference`, provider subscription id, status, lastPaidAt) + `BillingEvent` (idempotent webhook log,
  unique per provider event id, outcome PROCESSED/IGNORED/UNMATCHED); migration `20270513000000_billing` (applied locally).
- NEW `server/billing/safepay.ts`: env config (off unless SAFEPAY_SECRET_KEY + SAFEPAY_WEBHOOK_SECRET + SAFEPAY_PRO_PLAN_ID), checkout token
  (`POST {api}/client/passport/v1/token`, header X-SFPY-MERCHANT-SECRET), hosted URL (`/checkout/auth/login?plan_id&auth_token&env&redirect_url&cancel_url&reference`),
  X-SFPY-SIGNATURE HMAC-SHA512 (hex, raw body, constant-time), event parsing.
- NEW `server/billing/service.ts`: startCheckout (owner only; token first, then CHECKOUT_STARTED row), handleSafepayEvent (one transaction:
  payment.succeeded -> PRO until max(now, current end) + period + 3-day grace; failed/unpaid -> PAST_DUE; canceled/ended -> status only, Pro runs
  to the end of the paid period; unmatched -> admin list; redelivery -> DUPLICATE).
- Routes: `POST /api/sellers/[sellerId]/billing/checkout`, `POST /api/billing/safepay/webhook` (401 on bad signature, 500 = Safepay retries).
- UI: analytics "Subscribe with Safepay" (+ "Pay another way" manual request), return/cancel banners; admin "Payments to check" list.
- Tests: `server/billing/billing.test.ts` (10). Local end-to-end with temporary fake keys + signed webhooks: forged 401, valid -> PRO + ACTIVE +
  SYSTEM audit, redelivery DUPLICATE, unknown UNMATCHED. Temporary keys and test billing rows were removed afterwards (one `seller.plan_paid`
  audit row from the test remains; audit logs are append-only).
- Gaps in Safepay's public guide (confirm with Safepay before going live): whether `reference` is echoed in webhooks (we fall back to
  subscription id, then the admin list); exact period-end field; cancel-subscription API (not documented -> cancellation happens in Safepay's
  dashboard/support for now; Pro then lapses at the end of the paid period).

## Owner setup to go live
1. Safepay merchant account -> sandbox: create the Pro plan (amount in paisa, PKR, MONTH) and copy its plan token.
2. Developers -> Endpoints: add `<APP_URL>/api/billing/safepay/webhook` with subscription.* events (v2.0.0); copy the webhook secret.
3. Put SAFEPAY_ENV / SAFEPAY_SECRET_KEY / SAFEPAY_WEBHOOK_SECRET / SAFEPAY_PRO_PLAN_ID in the server env (never in git or chat).
4. Run one sandbox subscription end to end, then switch to production keys.

## Follow-ups
- Paddle adapter for foreign businesses (same service, second provider).
- Plan expiry reminder emails; sponsored placement reporting for advertisers.
