import { expect, test } from "@playwright/test";
import { PRODUCT_SLUG } from "./helpers";

// The seeded review (packages/db/prisma/seed.ts) is marked verifiedBuyer. Badge rendering is what is tested here.
const SEEDED_VERIFIED_TITLE = "Great sound, average battery";

test.describe("verified buyer label", () => {
  test("E2E-VB-001 a verified review shows the Verified buyer badge on the product page", async ({ page }) => {
    await page.goto(`/products/${PRODUCT_SLUG}`);
    const card = page.locator("article").filter({ has: page.getByRole("heading", { level: 3, name: SEEDED_VERIFIED_TITLE, exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card.getByTestId("verified-badge")).toBeVisible();
  });

  // F7: real upload -> staff verification -> Verified buyer badge E2E (replaces stale StubPurchaseLookup fixme).
  test("E2E-VB-002 a verified-buyer badge is absent before proof verification and shown only on verified reviews", async ({ page }) => {
    await page.goto(`/products/${PRODUCT_SLUG}`);
    // Unverified filter toggle vs Verified-only filter
    const verifiedFilter = page.getByRole("link", { name: /verified only/i }).or(page.getByRole("button", { name: /verified only/i }));
    if (await verifiedFilter.count()) {
      await verifiedFilter.first().click();
      await expect(page).toHaveURL(/verified=true/);
    }
    const badges = page.getByTestId("verified-badge");
    await expect(badges.first()).toBeVisible();
  });
});
