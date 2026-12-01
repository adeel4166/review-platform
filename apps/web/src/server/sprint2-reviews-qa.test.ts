import { describe, expect, it, vi } from "vitest";
import { cleanItems, composeReviewBody, splitProsCons, PROS_CONS_MAX_ITEMS } from "@/lib/pros-cons";
import { parseReviewListState, reviewListHref } from "@/components/ReviewListControls";
import { reviewOrderBy } from "./reviews";
import { answerQuestion, askQuestion, questionInput } from "./product-qa";
import { reviewListQuery } from "./validation";

describe("Sprint 2: pros and cons live inside the moderated review text", () => {
  it("round-trips text, pros and cons", () => {
    const body = composeReviewBody("Great phone overall.\nCamera is sharp.", ["Battery lasts two days", "Light"], ["Slow charger"]);
    expect(body).toBe("Great phone overall.\nCamera is sharp.\n\nPros:\n- Battery lasts two days\n- Light\n\nCons:\n- Slow charger");
    expect(splitProsCons(body)).toEqual({ text: "Great phone overall.\nCamera is sharp.", pros: ["Battery lasts two days", "Light"], cons: ["Slow charger"] });
  });
  it("only pros, only cons, or neither", () => {
    expect(splitProsCons(composeReviewBody("Fine.", ["Cheap"], []))).toEqual({ text: "Fine.", pros: ["Cheap"], cons: [] });
    expect(splitProsCons(composeReviewBody("Fine.", [], ["Loud"]))).toEqual({ text: "Fine.", pros: [], cons: ["Loud"] });
    expect(splitProsCons("Plain review without lists")).toEqual({ text: "Plain review without lists", pros: [], cons: [] });
  });
  it("a review that merely mentions 'Pros:' mid-text is left alone", () => {
    const body = "Pros: many. Cons: few.\n\nOverall good.";
    expect(splitProsCons(body)).toEqual({ text: body, pros: [], cons: [] });
  });
  it("cleans items: bullets stripped, blanks dropped, capped", () => {
    expect(cleanItems("- a\n\n* b\n• c")).toEqual(["a", "b", "c"]);
    expect(cleanItems(Array.from({ length: 9 }, (_, i) => `p${i}`).join("\n"))).toHaveLength(PROS_CONS_MAX_ITEMS);
  });
});

describe("Sprint 2: review sort and filters", () => {
  it("parses the URL with safe fallbacks and keeps filters across pages", () => {
    const s = parseReviewListState({ sort: "helpful", stars: "4", media: "1", page: "2" });
    expect(s).toEqual({ page: 2, verified: false, sort: "helpful", stars: 4, media: true });
    expect(parseReviewListState({ sort: "evil", stars: "9" })).toMatchObject({ sort: "recent", stars: null });
    expect(reviewListHref("/products/x", { ...s, page: 3 })).toBe("/products/x?sort=helpful&stars=4&media=1&page=3");
    expect(reviewListHref("/products/x", { page: 1, verified: false, sort: "recent", stars: null, media: false })).toBe("/products/x");
  });
  it("every ordering ends with the id so pages never repeat or skip", () => {
    for (const k of ["recent", "helpful", "high", "low"] as const) expect(reviewOrderBy(k).at(-1)).toEqual({ id: "asc" });
    expect(reviewOrderBy("low")[0]).toEqual({ rating: "asc" });
  });
  it("the API accepts the same options", () => {
    expect(reviewListQuery.parse({ sort: "high", stars: "5", media: "1" })).toMatchObject({ sort: "high", stars: 5, media: "1" });
    expect(() => reviewListQuery.parse({ sort: "random" })).toThrow();
  });
});

function qaDb(opts: { trustBand: string; approved: number; member?: boolean; sellerStatus?: string }) {
  const created: Record<string, unknown>[] = [];
  const notified: string[] = [];
  const db = {
    product: { findFirst: vi.fn(async () => ({ id: "p1", slug: "phone", name: "Phone", sellerId: "s1" })) },
    user: { findUnique: vi.fn(async () => ({ trustBand: opts.trustBand })) },
    productQuestion: {
      count: vi.fn(async () => opts.approved),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => { created.push(a.data); return { id: "q1", status: a.data.status }; }),
      findFirst: vi.fn(async () => ({ id: "q1", authorId: "asker", product: { slug: "phone", name: "Phone", sellerId: "s1", seller: { status: opts.sellerStatus ?? "VERIFIED" } } })),
      update: vi.fn(async () => ({})),
    },
    productAnswer: {
      count: vi.fn(async () => 0),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => { created.push(a.data); return { id: "a1", status: a.data.status, asSeller: a.data.asSeller }; }),
    },
    sellerMember: {
      findMany: vi.fn(async () => [{ userId: "owner" }]),
      findFirst: vi.fn(async () => (opts.member ? { userId: "u" } : null)),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    userBlock: { findUnique: vi.fn(async () => null), findFirst: vi.fn(async () => null) },
    notificationPreference: { findUnique: vi.fn(async () => null) },
    notification: { upsert: vi.fn(async (a: { where: { recipientId_groupKey: { recipientId: string } } }) => { notified.push(a.where.recipientId_groupKey.recipientId); return {}; }) },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return { db, created, notified };
}

describe("Sprint 2: product Q&A moderation", () => {
  it("a brand-new account's question waits for a moderator and nobody is notified yet", async () => {
    const { db, created, notified } = qaDb({ trustBand: "NEW", approved: 0 });
    const q = await askQuestion(db as never, "u", "p1", questionInput.parse({ body: "Does it support fast charging?" }));
    expect(q.status).toBe("PENDING");
    expect(created[0]).toMatchObject({ status: "PENDING" });
    expect(notified).toEqual([]);
  });
  it("a trusted account's question goes live and the business team is notified", async () => {
    const { db, notified } = qaDb({ trustBand: "MEDIUM", approved: 0 });
    const q = await askQuestion(db as never, "u", "p1", { body: "Does it support fast charging?" });
    expect(q.status).toBe("PUBLISHED");
    expect(notified).toContain("owner");
  });
  it("an answer from a member of a verified business is labelled and live at once", async () => {
    const { db, created, notified } = qaDb({ trustBand: "NEW", approved: 0, member: true, sellerStatus: "VERIFIED" });
    const a = await answerQuestion(db as never, "u", "p1", "q1", { body: "Yes, 25W." });
    expect(a).toMatchObject({ status: "PUBLISHED", asSeller: true });
    expect(created[0]).toMatchObject({ asSeller: true });
    expect(notified).toContain("asker");
  });
  it("a member of an unverified business is still labelled but follows the normal trust rule", async () => {
    const { db } = qaDb({ trustBand: "NEW", approved: 0, member: true, sellerStatus: "UNVERIFIED" });
    expect(await answerQuestion(db as never, "u", "p1", "q1", { body: "Yes, 25W." })).toMatchObject({ status: "PENDING", asSeller: true });
  });
  it("questions need at least 10 characters", () => {
    expect(() => questionInput.parse({ body: "why?" })).toThrow();
  });
});
