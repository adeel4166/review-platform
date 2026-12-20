import { describe, expect, it } from "vitest";
import { NAV_ITEMS, itemsForMode } from "./nav";
import { modeOf } from "./mode";

describe("modeOf", () => {
  it("puts feed, posts, profiles and create on the Social side", () => {
    for (const p of ["/", "/p/abc", "/u/sam", "/create"]) expect(modeOf(p)).toBe("social");
  });
  it("puts storefront pages on the Shop side", () => {
    for (const p of ["/shop", "/products", "/products/tv", "/compare", "/sellers/acme"]) expect(modeOf(p)).toBe("shop");
  });
  it("leaves shared pages without a mode so the last one is kept", () => {
    for (const p of ["/search", "/bookmarks", "/account/notifications", "/account/profile"]) expect(modeOf(p)).toBeNull();
  });
});

describe("itemsForMode", () => {
  const keys = (m: "social" | "shop") => itemsForMode(NAV_ITEMS, m).map((i) => i.key);
  it("never shows the same destination twice and keeps shared items in both", () => {
    for (const m of ["social", "shop"] as const) {
      const hrefs = itemsForMode(NAV_ITEMS, m).map((i) => i.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(keys(m)).toEqual(expect.arrayContaining(["search", "saved", "notifications", "profile"]));
    }
  });
  it("splits the sides", () => {
    expect(keys("social")).toContain("create");
    expect(keys("social")).not.toContain("explore");
    expect(keys("shop")).toEqual(expect.arrayContaining(["shopHome", "explore", "compare", "seller"]));
    expect(keys("shop")).not.toContain("create");
  });
});
