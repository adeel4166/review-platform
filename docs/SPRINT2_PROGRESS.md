# Sprint 2 progress (from docs/GAP_ANALYSIS_2026-12.md)

## 2A: review experience. Done, not committed yet. Migration `20270515000000_product_qa`.

1. **Sort and filters on product reviews**
   - Sorts: Most recent / Most helpful / Highest / Lowest.
   - Filters: by star (1-5, with counts) and "With photos".
   - Works together with "Verified only". The chosen sort and filters are kept in the URL while paging.
   - Code:
     - `components/ReviewListControls.tsx`: links only, no JS needed.
     - `server/reviews.ts`: `reviewOrderBy` (always ends with the id so paging is stable) and `listPublishedReviews` options `sort`/`stars`/`withMedia`.
     - API `GET /api/products/[id]/reviews?sort=&stars=&media=1&verified=1`.
2. **Pros/cons**
   - Two optional boxes on the review form, up to 5 lines each.
   - Stored at the end of the review text as `Pros:\n- …\n\nCons:\n- …`, so they go through the existing AI and human moderation, edits and versions. No new columns.
   - Shown on review cards as green/red lists (`lib/pros-cons.ts`).
3. **Product Q&A**
   - Data and logic:
     - Models `ProductQuestion` and `ProductAnswer`, logic in `server/product-qa.ts`.
     - Moderation follows the photo-post rule: LOW trust, or NEW trust with fewer than 3 approved items, waits for approval. Reports can hide an item. The queue is admin "Posts & reports".
     - Answers from members of the selling business are labelled "From the business"; members of a VERIFIED business are published at once.
   - Notifications:
     - New types `QUESTION_ASKED` (to the business team) and `QUESTION_ANSWERED` (to the asker), added to both the DB enum and the core list.
     - Approve/remove of Q&A sends CONTENT_RESTORED / CONTENT_REMOVED with the reason.
   - APIs:
     - `GET/POST /api/products/[id]/questions` (GET is public and on the 2FA-gate PUBLIC list)
     - `POST …/questions/[questionId]/answers`
     - Reports on questions and answers.
   - UI: `components/ProductQA.tsx` in the product page section `#questions`.
4. **Tests.** `server/sprint2-reviews-qa.test.ts` has 12 tests. Full suites show only the 15 known Windows-only failures.

## 2B: languages + review translation. Done, not committed yet. Migration `20270516000000_review_translations`.

1. **Language engine** (`src/i18n/`)
   - `config.ts`: en/fr/it/de/ur. The `rp_locale` cookie wins, then Accept-Language, then English.
   - `server.ts`: `getT()` for server components, cached per request.
   - `client.tsx`: `LocaleProvider` and `useT()` for client components.
   - `format.ts`: `makeT`. A missing translation shows the English text, never a raw key.
   - The root layout sets `<html lang dir>`, with `dir="rtl"` for Urdu, and gives each page only the active language's messages.
   - `LanguageSwitcher` in the footer writes the cookie (1 year) and reloads.
   - URLs are unchanged. Locale URLs for SEO (`/fr/...`) are a possible later step.
2. **Conversion.** About 130 pages and components use `getT()`/`useT()`, following `docs/I18N_CONVERSION_RULES.md`.
   - Hardcoded English was moved into keys in `i18n/extra/a-d.ts`: 864 keys. That brings the total to 2,104 English keys.
   - Still English on purpose:
     - admin/staff screens;
     - API/server messages;
     - values stored as data (category and store names);
     - brand names;
     - the home loading skeleton.
3. **Dictionaries:** `fr.ts`, `it.ts`, `de.ts`, `ur.ts`, machine-translated by AI with placeholder checks.
   - The test `server/sprint2b-i18n.test.ts` guards that no translation uses an unknown `{placeholder}`.
   - **Have a native speaker review them before marketing in each country.**
4. **Translate review.** `components/ReviewText.tsx` (inside `ReviewCard`) shows "Translate to <language>".
   - It calls `POST /api/reviews/[id]/translate` (public; rate-limited to 40/hour per IP and 3,000/day for the whole site).
   - Server code: `server/review-translate.ts`. It only translates PUBLISHED reviews, passes the review as JSON data (prompt-injection safe), uses Gemini then Groq through `product-import/ai.ts` `generateJsonText`, and caches each result in `ReviewTranslation` per review version and language.
   - The result is labelled "Translated to <language> by AI" with a "Show original" link (AI Act Art. 50).
5. **Tests changed for async server components:** `ui-v2.a11y` and `home.smoke`. `home.smoke` now uses the streaming renderer.
