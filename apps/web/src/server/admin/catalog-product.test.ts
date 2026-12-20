import { describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import type { Actor } from "../session";
import { deleteProduct, productPatch, updateProduct } from "./catalog";

const actor = { id: "a1", role: "admin", sid: "s1" } as unknown as Actor;
const NOW = new Date("2026-12-20T10:00:00Z");

function fakeDb(o: { reviews?: number; claims?: number; merged?: number; status?: string } = {}) {
  const updates: unknown[] = [];
  const deleted: string[] = [];
  const audit: { action: string }[] = [];
  const product = {
    findUnique: vi.fn<(a: unknown) => Promise<unknown>>(async () => ({ id: "p1", status: o.status ?? "ACTIVE", name: "Old", slug: "old", categoryId: "c1", purchaseUrl: null, priceLabel: null })),
    update: vi.fn<(a: { data: unknown }) => Promise<unknown>>(async (a) => { updates.push(a.data); return {}; }),
    count: vi.fn<(a: unknown) => Promise<number>>(async () => o.merged ?? 0),
    delete: vi.fn<(a: unknown) => Promise<unknown>>(async () => { deleted.push("product"); return {}; }),
  };
  const tx = {
    productImage: { deleteMany: vi.fn<(a: unknown) => Promise<unknown>>(async () => { deleted.push("images"); return {}; }) },
    productReviewSummary: { deleteMany: vi.fn<(a: unknown) => Promise<unknown>>(async () => { deleted.push("summary"); return {}; }) },
    product,
    auditLog: { create: vi.fn<(a: { data: { action: string } }) => Promise<unknown>>(async (a) => { audit.push({ action: a.data.action }); return {}; }) },
  };
  const db = {
    ...tx,
    category: { findUnique: vi.fn<(a: unknown) => Promise<unknown>>(async () => ({ id: "c1" })) },
    review: { count: vi.fn<(a: unknown) => Promise<number>>(async () => o.reviews ?? 0) },
    sellerOwnershipClaim: { count: vi.fn<(a: unknown) => Promise<number>>(async () => o.claims ?? 0) },
    $transaction: vi.fn<(x: unknown) => Promise<unknown>>(async (x) => (typeof x === "function" ? (x as (t: typeof tx) => Promise<unknown>)(tx) : Promise.all(x as Promise<unknown>[]))),
  };
  return { db: db as unknown as Db, updates, deleted, audit };
}

describe("updateProduct: buy link and price", () => {
  it("saves a clean buy link and stamps the price date", async () => {
    const f = fakeDb();
    await updateProduct(f.db, actor, "p1", productPatch.parse({ purchaseUrl: "https://www.amazon.com/dp/B000000000", priceLabel: "$19.99", reason: "fix link" }), NOW);
    expect(f.updates[0]).toMatchObject({ purchaseUrl: "https://www.amazon.com/dp/B000000000", priceLabel: "$19.99", priceUpdatedAt: NOW });
    expect(f.audit.map((a) => a.action)).toEqual(["product.admin_edit"]);
  });

  it("clears the link and price with null", async () => {
    const f = fakeDb();
    await updateProduct(f.db, actor, "p1", productPatch.parse({ purchaseUrl: null, priceLabel: null, reason: "remove link" }), NOW);
    expect(f.updates[0]).toMatchObject({ purchaseUrl: null, priceLabel: null, priceUpdatedAt: null });
  });

  it("refuses an unsafe address", async () => {
    const f = fakeDb();
    await expect(updateProduct(f.db, actor, "p1", productPatch.parse({ purchaseUrl: "http://127.0.0.1/admin", reason: "bad" }), NOW)).rejects.toMatchObject({ status: 400, code: "invalid_url" });
    expect(f.updates).toHaveLength(0);
  });

  it("leaves the link alone when it is not part of the change", async () => {
    const f = fakeDb();
    await updateProduct(f.db, actor, "p1", productPatch.parse({ name: "New name", reason: "rename" }), NOW);
    expect(f.updates[0]).toEqual({ name: "New name" });
  });
});

describe("deleteProduct", () => {
  it("deletes a product without history together with its photos, and audits it", async () => {
    const f = fakeDb();
    expect(await deleteProduct(f.db, actor, "p1", { reason: "test listing" })).toEqual({ deleted: true });
    expect(f.deleted).toEqual(["images", "summary", "product"]);
    expect(f.audit.map((a) => a.action)).toEqual(["product.delete"]);
  });

  it.each([{ reviews: 2 }, { claims: 1 }, { merged: 1 }])("refuses when the product has history (%o)", async (o) => {
    const f = fakeDb(o);
    await expect(deleteProduct(f.db, actor, "p1", { reason: "try" })).rejects.toMatchObject({ status: 409, code: "product_has_history" });
    expect(f.deleted).toEqual([]);
  });
});
