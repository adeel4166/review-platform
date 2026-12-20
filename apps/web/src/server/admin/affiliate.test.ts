import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import type { Actor } from "../session";
import { hasAffiliateTag, withAffiliateTag } from "../pricing";
import { affiliateOverview, deleteAffiliateTag, effectiveAffiliateTags, resetAffiliateCache, setAffiliateTag } from "./affiliate";

const actor = { id: "a1", role: "admin", sid: "s1" } as unknown as Actor;

function fakeDb(opts: { admin?: Record<string, string>; partner?: Record<string, string> } = {}) {
  let stored: unknown = opts.admin ? { ...opts.admin } : null;
  const audit: { action: string; metadata: unknown }[] = [];
  const db = {
    siteSetting: {
      findUnique: vi.fn<(a: unknown) => Promise<{ value: unknown } | null>>(async () => (stored ? { value: stored } : null)),
      upsert: vi.fn<(a: { update: { value: unknown } }) => Promise<unknown>>(async (a) => { stored = a.update.value; return {}; }),
    },
    productImportSettings: {
      findUnique: vi.fn<(a: unknown) => Promise<unknown>>(async () => (opts.partner ? { enabled: true, officialApiEnabled: true, scraperEnabled: true, aiEnhanceEnabled: true, geminiDailyLimit: 20, sellerDailyLimit: 25, appendPartnerTag: false, partnerTags: opts.partner, updatedAt: new Date(0) } : null)),
    },
    auditLog: { create: vi.fn<(a: { data: { action: string; metadata: unknown } }) => Promise<unknown>>(async (a) => { audit.push({ action: a.data.action, metadata: a.data.metadata }); return {}; }) },
    $transaction: vi.fn<(ops: Promise<unknown>[]) => Promise<unknown[]>>(async (ops) => Promise.all(ops)),
  };
  return { db: db as unknown as Db, raw: db, audit, stored: () => stored };
}

beforeEach(() => resetAffiliateCache());

describe("effectiveAffiliateTags", () => {
  it("admin tag beats the Product import tag, which beats the environment", async () => {
    const f = fakeDb({ admin: { "amazon.com": "admin-20" }, partner: { US: "import-20", UK: "import-21" } });
    const tags = await effectiveAffiliateTags(f.db, { AFFILIATE_AMAZON_TAGS: "amazon.com=env-20,amazon.co.uk=env-21,amazon.de=env-03" });
    expect(tags.get("amazon.com")).toBe("admin-20");
    expect(tags.get("amazon.co.uk")).toBe("import-21");
    expect(tags.get("amazon.de")).toBe("env-03");
  });

  it("falls back to the environment when the database is unavailable", async () => {
    const tags = await effectiveAffiliateTags({} as Db, { AFFILIATE_AMAZON_TAGS: "amazon.com=env-20" });
    expect(tags.get("amazon.com")).toBe("env-20");
  });

  it("ignores malformed stored rows", async () => {
    const f = fakeDb({ admin: { "amazon.com": "bad tag!", "evil.example": "x-20", "amazon.ca": "ok-20" } });
    const tags = await effectiveAffiliateTags(f.db, {});
    expect([...tags.entries()]).toEqual([["amazon.ca", "ok-20"]]);
  });

  it("is applied to links, and a link that already has a tag is left alone", async () => {
    const f = fakeDb({ admin: { "amazon.com": "admin-20" } });
    const tags = await effectiveAffiliateTags(f.db, {});
    expect(withAffiliateTag("https://www.amazon.com/dp/B000000000", tags)).toBe("https://www.amazon.com/dp/B000000000?tag=admin-20");
    expect(withAffiliateTag("https://www.amazon.com/dp/B000000000?tag=theirs-20", tags)).toContain("tag=theirs-20");
    expect(withAffiliateTag("https://www.amazon.fr/dp/B000000000", tags)).toBe("https://www.amazon.fr/dp/B000000000");
    expect(hasAffiliateTag("https://www.amazon.com/dp/B000000000", tags)).toBe(true);
    expect(hasAffiliateTag("https://www.amazon.fr/dp/B000000000", tags)).toBe(false);
  });
});

describe("set / change / delete", () => {
  it("adds, changes and removes a tag, auditing each step and refreshing the cache", async () => {
    const f = fakeDb();
    expect(await setAffiliateTag(f.db, actor, { domain: "amazon.com", tag: "first-20" })).toMatchObject({ changed: true });
    expect((await effectiveAffiliateTags(f.db, {})).get("amazon.com")).toBe("first-20");

    expect(await setAffiliateTag(f.db, actor, { domain: "amazon.com", tag: "second-20" })).toMatchObject({ changed: true });
    expect((await effectiveAffiliateTags(f.db, {})).get("amazon.com")).toBe("second-20");
    expect(await setAffiliateTag(f.db, actor, { domain: "amazon.com", tag: "second-20" })).toMatchObject({ changed: false });

    await deleteAffiliateTag(f.db, actor, { domain: "amazon.com" });
    expect((await effectiveAffiliateTags(f.db, {})).has("amazon.com")).toBe(false);
    await expect(deleteAffiliateTag(f.db, actor, { domain: "amazon.com" })).rejects.toMatchObject({ status: 404 });

    expect(f.audit.map((a) => a.action)).toEqual(["affiliate.tag.create", "affiliate.tag.update", "affiliate.tag.delete"]);
  });

  it("keeps the other storefronts when one is changed", async () => {
    const f = fakeDb({ admin: { "amazon.com": "us-20", "amazon.de": "de-21" } });
    await setAffiliateTag(f.db, actor, { domain: "amazon.com", tag: "us-30" });
    expect(f.stored()).toEqual({ "amazon.com": "us-30", "amazon.de": "de-21" });
  });
});

describe("affiliateOverview", () => {
  it("lists every storefront with the winning source", async () => {
    const f = fakeDb({ admin: { "amazon.com": "admin-20" }, partner: { UK: "import-21" } });
    const rows = await affiliateOverview(f.db, { AFFILIATE_AMAZON_TAGS: "amazon.de=env-03" });
    expect(rows).toHaveLength(20);
    expect(rows.find((r) => r.domain === "amazon.com")).toMatchObject({ effective: "admin-20", source: "admin" });
    expect(rows.find((r) => r.domain === "amazon.co.uk")).toMatchObject({ effective: "import-21", source: "import" });
    expect(rows.find((r) => r.domain === "amazon.de")).toMatchObject({ effective: "env-03", source: "env" });
    expect(rows.find((r) => r.domain === "amazon.fr")).toMatchObject({ effective: null, source: null });
  });
});
