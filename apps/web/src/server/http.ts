import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { isCrossOrigin } from "./origin";
import { randomBytes } from "node:crypto";
import { reportError } from "@rp/core";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public headers?: Record<string, string>,
    public details?: Record<string, unknown>,
  ) {
    super(message ?? code);
  }
}

export const json = (data: unknown, status = 200, headers?: Record<string, string>) => NextResponse.json(data, { status, headers });

/** Parses a JSON request body; malformed or non-JSON bodies become a 400. */
export async function readJson(req: Request): Promise<unknown> {
  if (isCrossOrigin(req)) throw new HttpError(403, "cross_origin", "Cross-origin request rejected");
  const ct = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (ct !== "application/json") throw new HttpError(415, "unsupported_media_type", "Content-Type must be application/json");
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "invalid_json", "Request body must be valid JSON");
  }
}

/**
 * For endpoints whose body is optional (`{}` or nothing): a missing or malformed body is `undefined`, but a cross-origin request is
 * still refused. `readJson(req).catch(() => undefined)` swallowed that 403 along with the parse errors.
 */
export async function readOptionalJson(req: Request): Promise<unknown> {
  try {
    return await readJson(req);
  } catch (e) {
    if (e instanceof HttpError && e.code === "cross_origin") throw e;
    return undefined;
  }
}

/**
 * Validation errors reach people through forms that show `error.message`, so it must read as plain language: a schema's own custom
 * message ("Product name is required") is kept; zod's generic wording ("Too small: expected string…") becomes "Please check …".
 */
export function friendlyValidationMessage(e: ZodError): string {
  const first = e.issues[0];
  if (!first) return "Please check the form and try again.";
  if (!/^(invalid|too (small|big)|expected|unrecognized|required)/i.test(first.message)) return first.message;
  const field = first.path.map(String).filter((p) => !/^\d+$/.test(p)).pop();
  return field ? `Please check the "${field.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}" field.` : "Please check the form and try again.";
}

/** Error name, Prisma code/meta and the meaningful lines of the message (Prisma puts the cause at the end). No request data. */
export function describeError(e: unknown): Record<string, unknown> {
  if (!(e instanceof Error)) return { name: "unknown" };
  const lines = e.message.split("\n").map((l) => l.trim()).filter(Boolean);
  const x = e as { code?: unknown; meta?: unknown };
  return {
    name: e.name,
    code: x.code ?? null,
    meta: x.meta ? JSON.stringify(x.meta).slice(0, 300) : null,
    first: lines[0]?.slice(0, 200) ?? "",
    last: lines.length > 1 ? lines[lines.length - 1]!.slice(0, 300) : null,
  };
}

/** Database errors with a clear cause become readable responses instead of a bare 500. Exported for tests. */
export function prismaHttpError(e: unknown): { status: number; code: string; message: string } | null {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code !== "string" || !/^P\d{4}$/.test(code)) {
    // MySQL check-constraint and similar raw errors arrive without a Prisma code.
    if (e instanceof Error && /Check constraint '([^']+)' is violated/i.test(e.message)) {
      return { status: 400, code: "constraint_failed", message: "Some details are not allowed. Please check the form and try again." };
    }
    return null;
  }
  switch (code) {
    case "P2021":
    case "P2022":
      return { status: 503, code: "db_outdated", message: "The server database needs an update (migration). Please try again later or contact support." };
    case "P2000":
      return { status: 400, code: "value_too_long", message: "One of the fields is too long. Please shorten it and try again." };
    case "P2002":
      return { status: 409, code: "conflict", message: "This already exists. Please change it and try again." };
    case "P2003":
    case "P2025":
      return { status: 409, code: "not_found_related", message: "Something this depends on no longer exists. Please refresh and try again." };
    case "P2011":
    case "P2012":
      return { status: 400, code: "missing_field", message: "A required field is missing. Please check the form." };
    case "P2024":
    case "P2028":
      return { status: 503, code: "busy", message: "The server is busy. Please try again in a minute." };
    default:
      return null;
  }
}

/** Wraps a route handler: maps validation/HTTP errors to JSON responses, hides internals on 500. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return json({ error: { code: e.code, message: e.message, ...(e.details ?? {}) } }, e.status, e.headers);
    if (e instanceof ZodError) {
      return json(
        { error: { code: "validation_error", message: friendlyValidationMessage(e), issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } },
        400,
      );
    }
    const known = prismaHttpError(e);
    // Short reference shown to the user and written to the log, so one failing request can be found with `grep <ref>`.
    const ref = randomBytes(4).toString("hex");
    console.error("unhandled route error", JSON.stringify({ ref, ...describeError(e) }));
    if (known) return json({ error: { code: known.code, message: `${known.message} (ref ${ref})`, ref } }, known.status);
    void reportError(e, { source: "web.route" }); // no-op unless SENTRY_DSN is set
    return json({ error: { code: "internal_error", message: `Internal server error (ref ${ref})`, ref } }, 500);
  }
}
