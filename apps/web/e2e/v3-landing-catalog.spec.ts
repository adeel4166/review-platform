import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PRODUCT_SLUG, LOGOTYPE, seedRatedProduct } from "./helpers";

/** V3-05: landing, catalog and product page redesign. */
const serious = (r: { violations: { impact?: string | null }[] }) => r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");

test.describe("V3-05 landing, catalog, product page", () => {
  // "/" is now the social feed (Social | Shop switch); the product landing moved to /shop.
  test("home keeps the hero; /shop has the hero, categories and product rows", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("actually trust");
    await page.goto("/shop");
    await expect(page.getByRole("heading", { level: 1, name: "Shop with real reviews" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Shop by category" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "New arrivals" })).toBeVisible();
  });

  test("category filter on the catalog narrows the list and marks the active chip", async ({ page }) => {
    await page.goto("/products"); // one click on a fresh page: this first navigation used to stall (NavCommitWatchdog)
    const chip = page.getByRole("navigation", { name: "Filter products" }).getByRole("link").nth(2); // 0 = Verified toggle, 1 = All
    await chip.click();
    await expect(page).toHaveURL(/category=/);
    await expect(page.getByRole("navigation", { name: "Filter products" }).locator('[aria-current="true"]')).toHaveCount(1);
  });

  test("product page shows the gallery region, histogram and opens the lightbox when images exist", async ({ page }) => {
    await page.goto(`/products/${await seedRatedProduct()}`); // the histogram shows once a product has ratings
    await expect(page.getByRole("region", { name: /photos$/ })).toBeVisible();
    await expect(page.getByTestId("rating-histogram").filter({ visible: true })).toBeVisible(); // streamed section can briefly exist twice
    const open = page.getByRole("button", { name: /full screen/ });
    if (await open.count()) {
      await open.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });

  for (const theme of ["light", "dark"] as const) {
    for (const path of ["/", `/products/${PRODUCT_SLUG}`]) {
      test(`axe: no serious issues on ${path} (${theme}, 360px)`, async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
        await page.addInitScript((th) => localStorage.setItem("rp-theme", th), theme);
        await page.goto(path);
        const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        expect(hasHScroll).toBe(false);
        expect(serious(await new AxeBuilder({ page }).exclude(LOGOTYPE).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze())).toEqual([]);
      });
    }
  }

  test("reduced motion: content renders fully visible", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/shop");
    await expect(page.getByRole("heading", { level: 2, name: "Shop by category" })).toBeVisible();
  });
});
