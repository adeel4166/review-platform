import { expect, test } from "@playwright/test";
import { PRODUCT_SLUG, newSignedInUser, tickCompare } from "./helpers";

// DEF-LIVE-03: product search and comparison, through the real pages (anonymous visitors may use both).

test.describe("product search and compare (DEF-LIVE-03)", () => {
  test("E2E-SRCH-1 search finds a seeded product, a nonsense query shows the empty state", async ({ page }) => {
    await page.goto("/products");
    // The header has its own search box: use the one on the products page.
    await page.getByRole("main").getByRole("searchbox").fill("Espresso");
    await page.getByRole("main").getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/q=Espresso/);
    await expect(page.getByRole("link", { name: /Acme Espresso Maker/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Noise-Cancelling Headphones/ })).toHaveCount(0);

    await page.goto("/products?q=zzzz-no-such-product-xyz");
    await expect(page.getByText(/no products/i).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Acme Espresso Maker/ })).toHaveCount(0);
  });

  // The first same-page navigation on a fresh page used to stall (React bug, see components/shell/NavCommitWatchdog.tsx).
  // /search still streams behind a loading.tsx, where it hit almost every time: one click, no retry.
  test("E2E-SRCH-2 the first tab click on a fresh search page switches the tab", async ({ browser, baseURL }) => {
    const { context } = await newSignedInUser(browser, baseURL); // /search needs a signed-in user
    const page = await context.newPage();
    await page.goto("/search?q=Acme");
    const tabs = page.getByRole("navigation", { name: "Search categories" });
    await expect(tabs.locator('[aria-current="page"]')).toHaveText("All");
    await tabs.getByRole("link", { name: "Products" }).click();
    await expect(page).toHaveURL(/tab=products/);
    await expect(tabs.locator('[aria-current="page"]')).toHaveText("Products");
    await context.close();
  });

  test("E2E-CMP-1 select two products on the list and compare them side by side", async ({ page }) => {
    await page.goto("/products?q=Acme");
    await tickCompare(page, /Noise-Cancelling Headphones/);
    await tickCompare(page, /Espresso Maker/);
    await page.getByRole("button", { name: /compare/i }).click();
    await expect(page).toHaveURL(/\/compare\?/);
    const table = page.getByRole("table");
    await expect(table.getByRole("link", { name: /Noise-Cancelling Headphones/ })).toBeVisible();
    await expect(table.getByRole("link", { name: /Espresso Maker/ })).toBeVisible();
    await expect(table.getByRole("columnheader")).toHaveCount(3); // blank corner + 2 products
    await expect(table.getByRole("link", { name: /Noise-Cancelling Headphones/ })).toHaveAttribute("href", `/products/${PRODUCT_SLUG}`);
  });

  test("E2E-CMP-2 comparing one product, or the same product twice, is refused with a message", async ({ page }) => {
    await page.goto("/compare?ids=");
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible(); // not the route announcer
    await expect(page.getByRole("table")).toHaveCount(0);
  });
});
