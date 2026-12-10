import { describe, expect, it } from "vitest";
import { affiliateTags, hasAffiliateTag, withAffiliateTag } from "./pricing";

const env = { AFFILIATE_AMAZON_TAGS: "amazon.com=ours-20, www.amazon.co.uk=ours-21, bad, amazon.de=<x>" };

describe("affiliate tags", () => {
  it("parses storefront=tag pairs and skips malformed ones", () => {
    expect([...affiliateTags(env)]).toEqual([["amazon.com", "ours-20"], ["amazon.co.uk", "ours-21"]]);
  });
  it("adds our tag only to untagged Amazon links of a configured storefront", () => {
    expect(withAffiliateTag("https://www.amazon.com/dp/B000000001", env)).toBe("https://www.amazon.com/dp/B000000001?tag=ours-20");
    expect(withAffiliateTag("https://www.amazon.co.uk/dp/B000000001?th=1", env)).toBe("https://www.amazon.co.uk/dp/B000000001?th=1&tag=ours-21");
    expect(withAffiliateTag("https://www.amazon.com/dp/B000000001?tag=seller-20", env)).toBe("https://www.amazon.com/dp/B000000001?tag=seller-20");
    expect(withAffiliateTag("https://www.amazon.de/dp/B000000001", env)).toBe("https://www.amazon.de/dp/B000000001");
    expect(withAffiliateTag("https://shop.example/p/1", env)).toBe("https://shop.example/p/1");
  });
  it("disclosure follows the effective link", () => {
    expect(hasAffiliateTag("https://www.amazon.com/dp/B000000001", env)).toBe(true);
    expect(hasAffiliateTag("https://www.amazon.com/dp/B000000001", {})).toBe(false);
    expect(hasAffiliateTag("https://shop.example/p/1?tag=x", env)).toBe(false);
  });
});
