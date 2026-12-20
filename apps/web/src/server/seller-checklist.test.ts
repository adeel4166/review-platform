import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: async () => null }));
vi.mock("@/server/db", () => ({ db: {} }));

import { attentionCounts, buildChecklist, type ChecklistFacts } from "./seller-checklist";

const empty: ChecklistFacts = {
  profile: { description: null, websiteUrl: null, contactEmail: null, contactPhone: null, whatsapp: null },
  products: [], verified: false, requestsSent: 0, reviews90: 0, replied: 0,
};
const done = (s: ReturnType<typeof buildChecklist>["steps"], k: string) => s.find((x) => x.key === k)!.done;

describe("buildChecklist", () => {
  it("a brand-new business has only the reply step done (nothing to reply to)", () => {
    const c = buildChecklist(empty);
    expect(c.done).toBe(1);
    expect(c.total).toBe(6);
    expect(done(c.steps, "reply")).toBe(true);
  });

  it("profile needs a description and at least one contact", () => {
    expect(done(buildChecklist({ ...empty, profile: { ...empty.profile, description: "We sell tea" } }).steps, "profile")).toBe(false);
    expect(done(buildChecklist({ ...empty, profile: { ...empty.profile, contactEmail: "a@b.co" } }).steps, "profile")).toBe(false);
    expect(done(buildChecklist({ ...empty, profile: { ...empty.profile, description: "We sell tea", whatsapp: "+92300000000" } }).steps, "profile")).toBe(true);
    expect(done(buildChecklist({ ...empty, profile: { ...empty.profile, description: "   ", whatsapp: "+92300000000" } }).steps, "profile")).toBe(false);
  });

  it("product step needs a live product; the link step needs every product to have one", () => {
    const pending = buildChecklist({ ...empty, products: [{ status: "PENDING", hasBuyLink: true }] });
    expect(done(pending.steps, "product")).toBe(false);
    expect(done(pending.steps, "buyLink")).toBe(true);
    const mixed = buildChecklist({ ...empty, products: [{ status: "ACTIVE", hasBuyLink: true }, { status: "ACTIVE", hasBuyLink: false }] });
    expect(done(mixed.steps, "product")).toBe(true);
    expect(done(mixed.steps, "buyLink")).toBe(false);
    expect(done(buildChecklist(empty).steps, "buyLink")).toBe(false);
  });

  it("reply step is open while reviews exist and none were answered", () => {
    expect(done(buildChecklist({ ...empty, reviews90: 3, replied: 0 }).steps, "reply")).toBe(false);
    expect(done(buildChecklist({ ...empty, reviews90: 3, replied: 1 }).steps, "reply")).toBe(true);
  });

  it("a finished business is 6 of 6", () => {
    const c = buildChecklist({
      profile: { description: "Tea", websiteUrl: null, contactEmail: "a@b.co", contactPhone: null, whatsapp: null },
      products: [{ status: "ACTIVE", hasBuyLink: true }], verified: true, requestsSent: 2, reviews90: 4, replied: 2,
    });
    expect(c.done).toBe(6);
  });
});

describe("attentionCounts", () => {
  it("counts unanswered reviews, live products without a link, and products waiting for approval", () => {
    const a = attentionCounts({
      ...empty, reviews90: 5, replied: 2,
      products: [{ status: "ACTIVE", hasBuyLink: false }, { status: "ACTIVE", hasBuyLink: true }, { status: "PENDING", hasBuyLink: false }],
    });
    expect(a).toEqual({ unanswered: 3, noLink: 1, pending: 1 });
  });

  it("is all zero for an empty business", () => {
    expect(attentionCounts(empty)).toEqual({ unanswered: 0, noLink: 0, pending: 0 });
  });
});
