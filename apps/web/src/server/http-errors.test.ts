import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ NextResponse: { json: (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), { status: init?.status ?? 200 }) } }));

const { handle, prismaHttpError } = await import("./http");

class FakePrismaError extends Error {
  constructor(message: string, public code: string, public meta?: unknown) { super(message); this.name = "PrismaClientKnownRequestError"; }
}

describe("handle() error mapping", () => {
  it("turns a missing DB column into a clear 503 with a ref", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await handle(async () => { throw new FakePrismaError("Invalid `prisma.product.create()` invocation:\n\nThe column `externalSource` does not exist", "P2022"); });
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: { code: string; ref: string; message: string } };
    expect(body.error.code).toBe("db_outdated");
    expect(body.error.message).toContain(body.error.ref);
    expect(String(err.mock.calls[0]?.[1])).toContain("externalSource");
    err.mockRestore();
  });

  it("unknown errors stay 500 but carry a ref", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await handle(async () => { throw new Error("boom"); });
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: { ref: string } }).error.ref).toMatch(/^[0-9a-f]{8}$/);
    err.mockRestore();
  });

  it("maps common Prisma codes", () => {
    expect(prismaHttpError(new FakePrismaError("x", "P2000"))?.status).toBe(400);
    expect(prismaHttpError(new FakePrismaError("x", "P2002"))?.status).toBe(409);
    expect(prismaHttpError(new Error("Check constraint 'chk_x' is violated."))?.code).toBe("constraint_failed");
    expect(prismaHttpError(new Error("other"))).toBeNull();
  });
});
