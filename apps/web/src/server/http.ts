import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { isCrossOrigin } from "./origin";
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
    // Name, DB error code and the first line of the message (trimmed) so a 500 can be diagnosed from the server log.
    console.error("unhandled route error", e instanceof Error ? JSON.stringify({ name: e.name, code: (e as { code?: unknown }).code ?? null, message: e.message.split("\n").find((l) => l.trim())?.slice(0, 200) ?? "" }) : "unknown");
    void reportError(e, { source: "web.route" }); // no-op unless SENTRY_DSN is set
    return json({ error: { code: "internal_error", message: "Internal server error" } }, 500);
  }
}
