# Review Platform

A full-stack, responsive **Social Product Review & Brand Discovery Platform** built with **Next.js 15 (App Router)**, **React 19**, **Tailwind CSS v4**, **Prisma + MySQL 8**, **Cloudinary** (auto-optimized photos & video reels), **Nodemailer SMTP**, and a **BullMQ / Outbox Worker**.

Architecture decisions and security specs live in [`docs/`](docs/README.md) (start with ADR-0001).

---

## Key Capabilities

- **Social Feed & Creator Studio (`/`, `/create`, `/p/[id]`)**
  - 3-column desktop social layout + fixed glassmorphic mobile bottom dock.
  - Split-screen **Create Studio** for standalone **Photo Posts**, **Video Reels**, **Catalog Reviews**, and **External Purchase Reviews** (Amazon, Daraz, Shopify, local stores).
  - Real-time **Likes**, **Comments** (with delete & live sync), **Follow / Unfollow**, **Bookmarks (`/bookmarks`)**, and **Share**.
- **Public Profiles (`/u/[handle]`)**
  - Instagram-style header with **Cover Photo** & **Profile Avatar** upload (Cloudinary WebP optimized), interactive **Followers / Following** modal, and separate **Posts**, **Reels**, **Reviews**, and **Saved** tabs.
- **Universal Live Search (`Ctrl+K`, `/search`)**
  - Instant search across **Accounts**, **Posts & Reels**, **Products**, and **Reviews** with category tabs and recent search history.
- **Real-Time Notifications (`/account/notifications`)**
  - Live header unread badge + toast alerts for Likes, Comments, and Followers, with role-relevant alert preferences.
- **Dedicated Seller Business Hub (`/seller/[id]`, `/sellers/new`, `/sellers/[slug]`)**
  - Separate 2-column Business Portal: **Overview & Analytics**, **Products & Outbound Buy Links** (Amazon, Walmart, Shopify, Daraz, Official Store) with **Click Tracking (`/api/products/[id]/go`)**, **Customer Reviews Inbox**, **Team & Access**, and **Brand Verification**.
- **Trust, Moderation & Security (`/admin/*`, `/account/security/2fa/setup`)**
  - AI + human moderation queues, Verified Purchase Proof OCR/forgery/pHash pipeline, Email verification via Nodemailer SMTP, and optional **Authenticator App (TOTP)** + **Email 2FA** + active session revocation.

---

## Project Structure

```text
review-platform/
├── apps/
│   ├── web/                          # Next.js 15 App Router web application
│   │   ├── public/images/            # Self-hosted editorial auth imagery
│   │   └── src/
│   │       ├── app/                  # App Router pages & REST API route handlers
│   │       │   ├── api/              # Auth, posts, likes, comments, bookmarks, search, sellers, admin
│   │       │   ├── account/          # Profile settings, notifications, security/2FA, submissions
│   │       │   ├── admin/            # Staff moderation, proofs, appeals, approvals, enforcement
│   │       │   ├── bookmarks/        # Saved posts collection
│   │       │   ├── create/           # Split-screen Photo / Reel / Review studio
│   │       │   ├── p/[id]/           # Single post & reel detail view
│   │       │   ├── products/         # Product catalog, comparison & product detail pages
│   │       │   ├── search/           # Universal search results page
│   │       │   ├── seller/           # Dedicated Seller Business Hub & Brand Verification
│   │       │   ├── sellers/          # Brand onboarding & public brand storefronts
│   │       │   └── u/[handle]/       # Public user profile (Posts / Reels / Reviews)
│   │       ├── components/
│   │       │   ├── account/          # Security, 2FA, step-up & erasure controls
│   │       │   ├── admin/            # Moderation console & queues
│   │       │   ├── appeals/          # Appeals, approvals & enforcement UI
│   │       │   ├── create/           # Split-screen CreatePostComposer
│   │       │   ├── home/             # 3-column HomeGate, SocialFeed, PostActions
│   │       │   ├── notifications/    # Instagram-style NotificationCenter
│   │       │   ├── profile/          # ProfileEditor, Cover/Avatar upload, StatsBar, FollowButton
│   │       │   ├── seller/           # SellerProductsPanel, ClaimWizard, TeamPanel, CreateSellerForm
│   │       │   └── ui/               # Reusable accessible primitives (Avatar, Badge, EmptyState, ...)
│   │       └── server/               # Server-side auth, role guards, DB services & security headers
│   └── worker/                       # Background worker (BullMQ processors, proof pipeline, mail-relay)
├── packages/
│   ├── core/                         # Pure domain logic: Cloudinary, Nodemailer, AI, trust, moderation, Zod
│   └── db/                           # Prisma schema, 25 MySQL 8 migrations, admin bootstrap script
├── design/                           # Semantic CSS tokens, Tailwind theme preset & contrast checks
├── infra/                            # Dockerfiles, Caddy, ClamAV, MinIO, Redis & AppArmor configs
├── scripts/                          # Bundle budgets, smoke checks, preflight & OPS-003 verification
└── docs/                             # Architecture Decision Records (ADRs), QA & security specs
```

---

## Local Quick-Start

Requires **Node 20+**, **pnpm 9+**, and **MySQL 8**.

```bash
# 1. Copy environment template and fill in MySQL, SMTP, Cloudinary, and random auth secrets
cp .env.example .env
cp .env apps/web/.env.local

# 2. Install dependencies, apply all 25 MySQL migrations & generate Prisma client
pnpm install
pnpm --filter @rp/db exec prisma migrate deploy
pnpm db:generate

# 3. (Optional) Create a real Super Admin account
pnpm --filter @rp/db exec tsx prisma/create-admin.ts

# 4. Run web app (http://localhost:3000) & Nodemailer email verification relay
pnpm --filter @rp/web dev
pnpm mail:relay
```

> `.env` and `apps/web/.env.local` are git-ignored. Never commit real credentials or secrets.

---

## Quality & Security Gate

```bash
pnpm lint                                             # ESLint across all packages
pnpm --filter @rp/core typecheck                      # Core TypeScript check
pnpm --filter @rp/web exec tsc -p .                   # Web TypeScript check
pnpm --filter @rp/web build                           # Production Next.js build
node scripts/bundle-budget.mjs                        # Route JS & CSS size budgets
node scripts/ops003-no-test-hooks.mjs apps/web/.next  # Zero test hooks in production output
node scripts/preview-smoke.mjs http://127.0.0.1:3000  # Live HTTP 200 smoke check
```
