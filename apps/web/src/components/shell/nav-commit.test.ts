import { describe, expect, it } from "vitest";
import { navKey, NUDGE_DELAYS_MS } from "./nav-commit";

const BASE = "http://localhost:3000/products";

describe("navKey", () => {
  it("drops the hash and Next's _rsc cache-buster", () => {
    expect(navKey("/products?category=books&_rsc=abc#top", BASE)).toBe("/products?category=books");
  });
  it("treats query order and encoding spellings as the same URL", () => {
    expect(navKey("/products?verified=1&category=books", BASE)).toBe(navKey("http://localhost:3000/products?category=books&verified=1", BASE));
    expect(navKey("/search?q=a%20b", BASE)).toBe(navKey("/search?q=a+b", BASE));
  });
  it("keeps a bare path without a trailing ?", () => {
    expect(navKey("/products#reviews", BASE)).toBe("/products");
  });
});

describe("NUDGE_DELAYS_MS", () => {
  it("rises and stops within a few seconds", () => {
    expect([...NUDGE_DELAYS_MS]).toEqual([...NUDGE_DELAYS_MS].sort((a, b) => a - b));
    expect(NUDGE_DELAYS_MS.at(-1)).toBeLessThanOrEqual(10_000);
  });
});

describe("instrumentation-client", () => {
  it("fires the event the watchdog listens for", async () => {
    const { NAV_START_EVENT, NAV_START_GLOBAL } = await import("./nav-commit");
    const src = await import("node:fs").then((fs) => fs.readFileSync(new URL("../../instrumentation-client.ts", import.meta.url), "utf8"));
    expect(src).toContain(`"${NAV_START_EVENT}"`);
    expect(src).toContain(`.${NAV_START_GLOBAL} =`);
  });
});
