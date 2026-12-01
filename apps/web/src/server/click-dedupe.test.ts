import { afterEach, describe, expect, it, vi } from "vitest";
import { configureRateLimit, isFirstClick } from "./ratelimit";

const down = { incr: vi.fn(async () => { throw new Error("down"); }), pexpire: vi.fn(async () => { throw new Error("down"); }), pttl: vi.fn(async () => { throw new Error("down"); }) };
const req = () => new Request("http://app.test/api/products/p1/go");

describe("outbound click de-duplication", () => {
  afterEach(() => configureRateLimit(undefined));
  it("counts one click per visitor per product per hour, even when Redis is down", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    configureRateLimit(down as never, { RATE_LIMIT_ENABLED: true });
    expect(await isFirstClick(req(), "dedupe-p1")).toBe(true);
    expect(await isFirstClick(req(), "dedupe-p1")).toBe(false);
    expect(await isFirstClick(req(), "dedupe-p2")).toBe(true);
    quiet.mockRestore();
  });
});
