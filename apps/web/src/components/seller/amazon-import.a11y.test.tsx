// @vitest-environment jsdom
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { axe, toHaveNoViolations } from "jest-axe";
import { describe, expect, it, vi } from "vitest";
import { AmazonImportCard } from "./AmazonImportCard";
import { SellerProductsPanel } from "./SellerProductsPanel";
import { ProductImportAdmin } from "../admin/ProductImportAdmin";

expect.extend(toHaveNoViolations);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

async function check(el: ReactElement) {
  document.body.innerHTML = `<main><h1>Page</h1>${renderToStaticMarkup(el)}</main>`;
  return axe(document.body);
}

describe("Amazon import UI", () => {
  it("import card is labelled and lists every marketplace", async () => {
    // Rendered inside the product form (section h2 → form h3), so the card heading is an h4.
    expect(await check(createElement("section", null, createElement("h2", null, "Products"), createElement("h3", null, "Add product"),
      createElement(AmazonImportCard, { sellerId: "s1", onDraft: () => undefined })))).toHaveNoViolations();
    const html = renderToStaticMarkup(createElement(AmazonImportCard, { sellerId: "s1", onDraft: () => undefined }));
    expect(html).toContain("Import from Amazon");
    expect(html).toContain('value="FR"');
    expect(html).toContain('value="US"');
  });

  it("product panel shows the import box only when the admin policy enables it", async () => {
    const base = { sellerId: "s1", sellerName: "Acme", canManage: true, products: [] };
    expect(renderToStaticMarkup(createElement(SellerProductsPanel, { ...base, amazonImport: true }))).toContain("Import from Amazon");
    expect(renderToStaticMarkup(createElement(SellerProductsPanel, base))).not.toContain("Import from Amazon");
    expect(await check(createElement(SellerProductsPanel, { ...base, amazonImport: true }))).toHaveNoViolations();
  });

  it("admin screen renders its loading state accessibly", async () => {
    expect(await check(createElement(ProductImportAdmin))).toHaveNoViolations();
  });
});
