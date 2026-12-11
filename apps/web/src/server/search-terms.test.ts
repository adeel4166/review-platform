import { describe, expect, it } from "vitest";
import { everyWord, likeSafe, searchTerms } from "./search-terms";

describe("search terms (QA search fixes)", () => {
  it("escapes LIKE wildcards so % and _ match themselves", () => {
    expect(likeSafe("100%_a\\b")).toBe("100\\%\\_a\\\\b");
    expect(searchTerms("%").text).toBe("\\%");
  });
  it("drops the leading @ for handles", () => {
    expect(searchTerms("@adeel4166")).toMatchObject({ q: "@adeel4166", handle: "adeel4166", text: "adeel4166" });
  });
  it("splits words (max 6) and requires every word", () => {
    const t = searchTerms("  hp   laptop ");
    expect(t.words).toEqual(["hp", "laptop"]);
    expect(everyWord(t.words, (w) => [{ name: { contains: w } }])).toEqual({ AND: [{ OR: [{ name: { contains: "hp" } }] }, { OR: [{ name: { contains: "laptop" } }] }] });
    expect(searchTerms("a b c d e f g h").words).toHaveLength(6);
  });
});
