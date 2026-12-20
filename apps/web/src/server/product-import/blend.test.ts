import { describe, expect, it } from "vitest";
import { withPlatformReviews, type BuyerInsight } from "./insight";

const ext = (score: number, verdict: BuyerInsight["verdict"]) => ({
  insight: { verdict, score, summary: "s", pros: [], cons: [], whoFor: null, confidence: "HIGH", reviewsRead: 8, provider: "GEMINI", generatedAt: "" } satisfies BuyerInsight,
});

describe("withPlatformReviews", () => {
  it("leaves the verdict alone without platform reviews", () => {
    const e = ext(8.4, "BUY");
    expect(withPlatformReviews(e, null, 0)).toBe(e);
    expect(withPlatformReviews(null, 4, 3)).toBeNull();
  });
  it("moves toward our reviewers as their number grows", () => {
    expect(withPlatformReviews(ext(8.4, "BUY"), 2, 1)!.insight).toMatchObject({ verdict: "BUY", score: 7.9, platformReviews: 1 });
    expect(withPlatformReviews(ext(8.4, "BUY"), 2, 40)!.insight).toMatchObject({ verdict: "AVOID", score: 4.3 });
  });
});
