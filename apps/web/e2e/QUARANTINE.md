# Quarantine and known gaps

Tests here are either skipped (`test.fixme`, a known gap in the product) or tagged `@quarantine` (run in the
`quarantine` Playwright project, non-blocking in CI). A test leaves quarantine only after it has passed 10 runs in
a row on `main`. Each entry needs an owner and the task that fixes it.

| ID | Status | Why | What unblocks it |
|---|---|---|---|
| E2E-MOD-006 | `@quarantine` (runs, non-blocking) | Needs the media worker to finish processing (ClamAV scan, libvips variants). CI does not run ClamAV, so the photo stays PROCESSING or FAILED. | ClamAV and libvips in the CI worker (M2-3 infra). |
| E2E-M4-004, E2E-M5-001, E2E-M5-002 | skipped in CI (`NEEDS_CLAMAV`) | A photo only goes public after the ClamAV scan; CI has no ClamAV. Set `E2E_CLAMAV=1` where it runs. | ClamAV in the CI worker. |
| E2E-MOD-002, E2E-MOD-004, E2E-REPLY-1 | `fixme` (skipped) | AI-held items keep case state PENDING, but the admin "Waiting for you" queue only lists NEEDS_HUMAN, so they never show up. | PR #4 (held-queue fix), then remove the fixme. |
| E2E-003, E2E-004 (m6-hold-appeal) | `fixme` (skipped) | The hold-expiry sweeper (`apps/worker/src/moderation/sweep.ts`) is never scheduled by the worker. | Wire `runSweep` into the worker with a timer. |
| E2E-M4-003, V3-05 category filter | `fixme` (skipped) | On a freshly loaded page the first query-only navigation (Verified switch, category chip) fetches the RSC payload but never commits; URL and list stay. A reload and second click work. | Find why the first same-route navigation is dropped. |
| V3-07 palette (4 tests), A11Y-KB-2, INP-2 | `fixme` (skipped) | The Ctrl+K palette was rebuilt as live search: no combobox/listbox, focus trap, focus return or input label, and guest search answers 401. | Bring the a11y back to the palette, or rewrite the specs for the new design. |
| E2E-VB-002 | `fixme` (skipped) | The worker uses `StubPurchaseLookup` with no records, so a new review is never marked as a Verified buyer. The seeded review is verified instead (E2E-VB-001). | An order or purchase integration (ADR-0008). |

## Found while writing the suite (product bugs, not test problems)

- **Failed photo uploads are hidden on the success screen.** `ReviewForm.onSubmit` sets `done` after
  `Promise.all(uploads)`, but `upload()` swallows its own errors into a per-photo `failed` state. The author sees
  "Thanks! Your review is pending moderation" even when a photo upload failed. E2E-MOD-005 checks the asset on the
  API, not the screen, so it catches this case without depending on the UI.
- ~~No login or registration page~~ Fixed in M2-12: E2E-AUTH-007..012 cover the form journey.

Neither is fixed here: production source is out of scope for this task.
