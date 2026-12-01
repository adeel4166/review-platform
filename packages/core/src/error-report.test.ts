import { afterEach, describe, expect, it, vi } from "vitest";
import { parseDsn, reportError } from "./error-report";

describe("error reporting (Sentry envelope, no SDK)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("parses a Sentry DSN into the envelope endpoint", () => {
    expect(parseDsn("https://abc123@o1.ingest.sentry.io/4507")).toEqual({ endpoint: "https://o1.ingest.sentry.io/api/4507/envelope/", key: "abc123" });
    expect(parseDsn("not a dsn")).toBeNull();
    expect(parseDsn("https://o1.ingest.sentry.io/4507")).toBeNull();
    expect(parseDsn(undefined)).toBeNull();
  });

  it("does nothing without SENTRY_DSN", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await reportError(new Error("boom"), {}, {} as NodeJS.ProcessEnv);
    expect(f).not.toHaveBeenCalled();
  });

  it("sends a scrubbed event and never throws", async () => {
    const f = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", f);
    await reportError(new Error("failed for ali@example.com from 10.1.2.3"), { route: "/api/x" }, { SENTRY_DSN: "https://k@o1.ingest.sentry.io/1" } as NodeJS.ProcessEnv);
    expect(f).toHaveBeenCalledTimes(1);
    const body = String((f.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body).not.toContain("ali@example.com");
    expect(body).not.toContain("10.1.2.3");
    expect(body).toContain("/api/x");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network"); }));
    await expect(reportError(new Error("x"), {}, { SENTRY_DSN: "https://k@o1.ingest.sentry.io/1" } as NodeJS.ProcessEnv)).resolves.toBeUndefined();
  });
});
