import { describe, expect, it } from "vitest";
import { storeSearchLinks } from "./store-links";

const tags = new Map([["amazon.com", "ours-20"]]);

describe("storeSearchLinks", () => {
  it("encodes the query and tags only Amazon", () => {
    const [amazon, ebay, walmart] = storeSearchLinks(" vacuum & mop ", tags);
    expect(new URL(amazon!.url).searchParams.get("k")).toBe("vacuum & mop");
    expect(new URL(amazon!.url).searchParams.get("tag")).toBe("ours-20");
    expect(amazon!.affiliate).toBe(true);
    expect(ebay!.url).toBe("https://www.ebay.com/sch/i.html?_nkw=vacuum%20%26%20mop");
    expect(walmart!.affiliate).toBe(false);
  });
  it("filters by store and ignores an empty query", () => {
    expect(storeSearchLinks("tv", tags, "ebay").map((l) => l.id)).toEqual(["ebay"]);
    expect(storeSearchLinks("  ", tags)).toEqual([]);
  });
});
