import { afterEach, describe, expect, it, vi } from "vitest";
import { ruleFlags } from "./prisma-store";

const db = (o: { dup?: boolean; banned?: string[] } = {}) => ({
  review: { findFirst: vi.fn(async () => (o.dup ? { id: "r2" } : null)) },
  bannedMediaHash: { findMany: vi.fn(async () => (o.banned ?? []).map((sha256) => ({ sha256 }))) },
});
const body = "This is a long enough review body to be checked for copy and paste duplicates.";

describe("ruleFlags (deterministic moderation rules)", () => {
  afterEach(() => { delete process.env.MODERATION_BLOCKLIST; delete process.env.MODERATION_BAD_URL_HOSTS; });

  it("clean content raises nothing", async () => {
    expect(await ruleFlags(db(), { text: body, body, productId: "p", authorId: "a", reviewId: "r" })).toEqual([]);
  });
  it("flags operator blocklist words and bad link hosts from env", async () => {
    process.env.MODERATION_BLOCKLIST = "buy followers, casino";
    process.env.MODERATION_BAD_URL_HOSTS = "spam.example";
    const flags = await ruleFlags(db(), { text: "Great casino deal at https://spam.example/x", body: "x" });
    expect(flags.sort()).toEqual(["RULE_BAD_URL", "RULE_BLOCKLIST"]);
  });
  it("flags the same text posted by another author on the same product", async () => {
    const d = db({ dup: true });
    expect(await ruleFlags(d, { text: body, body, productId: "p", authorId: "a", reviewId: "r" })).toEqual(["RULE_DUPLICATE_TEXT"]);
    expect(d.review.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ productId: "p", authorId: { not: "a" }, body }) }));
  });
  it("flags banned media hashes", async () => {
    expect(await ruleFlags(db({ banned: ["h1"] }), { text: body, body, mediaSha256: ["h1", "h2"] })).toEqual(["RULE_BANNED_MEDIA"]);
  });
});
