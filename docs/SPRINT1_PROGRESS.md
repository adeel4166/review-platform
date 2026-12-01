# Sprint 1 progress: launch blockers (from docs/GAP_ANALYSIS_2026-12.md)

Status: code done; QA run results in the session. Migration `20270514000000_social_safety`.

## Done
1. **Posts/reels moderation + reporting** (DSA Art. 16/17, PECA)
   - `server/social-moderation.ts`:
     - Who goes live: LOW trust waits for approval; NEW trust waits until 3 posts are approved; everyone else goes live. When a real `MODERATION_PROVIDER` is configured, the caption is AI-checked.
     - Reports: weighted reports reaching 3 hide a post or comment (HIDDEN).
     - Public notices: `createNotice`.
     - Admin: `listSocialQueue` and `decideSocial`. KEEP or REMOVE; REMOVE needs a reason, which the author sees as a CONTENT_REMOVED notification.
   - Schema:
     - `SocialReport` model: holds reports and notices.
     - `SocialPostComment.status`: lists and counts only show PUBLISHED comments.
   - APIs:
     - `POST /api/posts/[id]/reports`
     - `POST /api/posts/[id]/comments/[commentId]/reports`
     - `POST /api/notices` (public, rate-limited per IP; in the 2FA-gate PUBLIC list)
     - `GET /api/admin/social-moderation` and `POST /api/admin/social-moderation/decide`
   - UI:
     - Report buttons: a flag on the post action row and on comments (`ReportDialog` gained `compact` and `endpoint`).
     - Composer shows "sent for a quick check" when a post waits for approval.
     - Admin page `/admin/social` ("Posts & reports").
     - Public `/report-content` form (`NoticeForm`), linked from the footer.
     - The notification centre shows the removal reason.
   - Emails: outbox `notice.received` / `notice.decided` -> worker `sendNoticeEmail` (templates `notice_received` / `notice_decided` in core `mail.ts`).
2. **No config leak in upload errors.** `api/posts` no longer mentions `.env.local` or the secret name; details go to the server log only. The external-review upload also handles failures now.
3. **Signed one-time invites** (`server/review-invites.ts`)
   - Sellers create links with `POST /api/sellers/[sellerId]/products/[productId]/invite-link`. Each link is HMAC-signed with AUTH_SECRET, lasts 60 days and labels one review: `Review.inviteNonce` is unique per product.
   - Old `?invite=1` links no longer label reviews.
4. **Terms and 16+ at sign-up.** `registerInput.acceptTerms` is a literal `true` and is stored as `users.termsAcceptedAt`. The checkbox is on the register form. Tests and e2e send `acceptTerms: true`.
5. **Cookies.** There are no trackers, so no banner is needed. The privacy page lists exactly what is stored and promises consent before any future analytics.
6. **Google login works**
   - `server/google-auth.ts` maps a Google-verified email to our user: it links the account, or creates it, or cleanly takes over an unverified account (password removed, tokens invalidated, per T-02).
   - `auth.ts` gained a `signIn` callback and Google handling in the `jwt` callback.
   - `GoogleSignInButton` is shown on /login and /register only when `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set.
   - `/login/continue` routes users with 2FA to the second step.
   - **The fake "Email verification codes" switch was removed** and replaced by an honest "Security email alerts: always on" status.
7. **Error monitoring.** `packages/core/src/error-report.ts` sends errors to Sentry/GlitchTip through the envelope API, with no SDK.
   - It is wired into `http.ts handle()`, `instrumentation.ts onRequestError` and worker `job.failed`.
   - It is off unless `SENTRY_DSN` is set. Emails, IPs and tokens are scrubbed.
8. **Bot check.** Cloudflare Turnstile (`server/turnstile.ts`, `components/TurnstileWidget.tsx`) covers register, posts (all modes), product reviews and notices.
   - It is off unless `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are set.
   - When on, the CSP adds `frame-src https://challenges.cloudflare.com`.
   - If Cloudflare cannot be reached, the request is let through and rate limits still apply.
9. **Config.** `docker-compose.vps.yml` and `.env.vps.example` gained optional AUTH_GOOGLE_*, TURNSTILE_* and SENTRY_DSN. `docs/ops/vps-production.md` explains them.

## Not code (owner must do)
- EU legal representative (DSA Art. 13 + GDPR Art. 27), SCCs for Pakistan access, DPAs with processors.

## Next
- Sprint 2: i18n FR/IT/DE/Urdu + review translation; review sort/filters, pros/cons, Q&A.
- Sprint 3: WhatsApp/email review requests, CSV order import; Pakistan seller trust profiles + unboxing reviews.
- Sprint 4: PWA/push, full-text search + real trending, product follow/wishlist + price alerts, reviewer badges, Google feed.
