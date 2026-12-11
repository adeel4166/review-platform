import { describe, expect, it } from "vitest";
import { format } from "./format";

describe("format (QA singulars)", () => {
  it("reads 1 review, not 1 reviews", () => {
    expect(format("{count} reviews", { count: 1 })).toBe("1 review");
    expect(format("{total} products · honest", { total: 1 })).toBe("1 product · honest");
    expect(format("Showing {count} reviews, verified only", { count: 1 })).toBe("Showing 1 review, verified only");
    expect(format("{count} replies", { count: 1 })).toBe("1 reply");
  });
  it("leaves other numbers alone", () => {
    expect(format("{count} reviews", { count: 11 })).toBe("11 reviews");
    expect(format("{count} reviews", { count: 21 })).toBe("21 reviews");
    expect(format("{count} reviews", { count: 0 })).toBe("0 reviews");
    expect(format("{n} stars", { n: "4.1" })).toBe("4.1 stars");
    expect(format("{n} stars", { n: "1.5" })).toBe("1.5 stars");
    expect(format("{count} reviews", { count: 1234 })).toBe("1234 reviews");
  });
});
