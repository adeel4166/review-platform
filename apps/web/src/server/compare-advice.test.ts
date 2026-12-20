import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

import { parseAdvice, pickWinner, usefulSpec, type CompareFacts } from "./compare-advice";

const f = (id: string, score: number | null, ratingCount = 0) => ({ id, score, ratingCount }) as CompareFacts;

describe("compare advice", () => {
  it("picks the best score, more ratings on a tie, nothing when only one can be judged", () => {
    expect(pickWinner([f("a", 8, 10), f("b", 8, 90), f("c", 7)])?.id).toBe("b");
    expect(pickWinner([f("a", 8), f("b", null)])).toBeNull();
  });
  it("maps AI picks to product ids and refuses links or junk", () => {
    expect(parseAdvice('{"summary":"A is lighter.","picks":[{"n":2,"pickIf":"Choose this if you travel"}]}', ["x", "y"])).toEqual({ summary: "A is lighter.", pickIf: { y: "Choose this if you travel" } });
    expect(parseAdvice('{"summary":"see https://bad.example","picks":[]}', ["x"])).toBeNull();
    expect(parseAdvice("not json", ["x"])).toBeNull();
  });
  it("hides codes but keeps what helps a choice", () => {
    expect(["ASIN", "UPC", "Item model number", "Mfr Part Number", "Unit Count"].filter(usefulSpec)).toEqual([]);
    expect(["Item Weight", "Noise Control", "Charging Time", "Color"].every(usefulSpec)).toBe(true);
  });
});
