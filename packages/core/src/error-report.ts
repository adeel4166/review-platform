import { randomBytes } from "node:crypto";
import { systemClock } from "./clock";
import { scrubString } from "./log-scrub";

/**
 * Minimal error monitoring (Sprint 1): sends unhandled server/worker errors to Sentry (or any Sentry-compatible service such as
 * GlitchTip) over its public envelope API, without an SDK. Off unless SENTRY_DSN is set. Never throws, never blocks longer than
 * 3 s, and sends only the error type, a scrubbed message (emails/IPs/tokens removed), the stack and a few tags: no request
 * bodies, cookies, headers or user data.
 */
interface Dsn { endpoint: string; key: string }

export function parseDsn(dsn: string | undefined): Dsn | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.replace(/^\/+|\/+$/g, "").split("/").pop();
    if (!u.username || !projectId || !/^\d+$/.test(projectId) || (u.protocol !== "https:" && u.protocol !== "http:")) return null;
    return { endpoint: `${u.protocol}//${u.host}/api/${projectId}/envelope/`, key: u.username };
  } catch {
    return null;
  }
}

/** Sentry stack frames from a V8 stack string (innermost frame last, as Sentry expects). */
function frames(stack: string | undefined) {
  if (!stack) return undefined;
  const out = stack.split("\n").slice(1, 31).map((line) => {
    const m = /at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line.trim());
    return m ? { function: m[1] ?? "?", filename: m[2], lineno: Number(m[3]), colno: Number(m[4]), in_app: !m[2]!.includes("node_modules") } : null;
  }).filter((f): f is NonNullable<typeof f> => !!f);
  return out.length ? { frames: out.reverse() } : undefined;
}

export async function reportError(err: unknown, tags: Record<string, string | number | undefined> = {}, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const dsn = parseDsn(env.SENTRY_DSN);
  if (!dsn) return;
  try {
    const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : "non-error thrown");
    const eventId = randomBytes(16).toString("hex");
    const now = systemClock.now();
    const event = {
      event_id: eventId,
      timestamp: now.getTime() / 1000,
      platform: "node",
      level: "error",
      environment: env.SENTRY_ENVIRONMENT || env.APP_ENV || env.NODE_ENV || "production",
      ...(env.SENTRY_RELEASE ? { release: env.SENTRY_RELEASE } : {}),
      tags: Object.fromEntries(Object.entries(tags).filter(([, v]) => v !== undefined).map(([k, v]) => [k, scrubString(String(v)).slice(0, 200)])),
      exception: { values: [{ type: e.name || "Error", value: scrubString(e.message || "").slice(0, 500), stacktrace: frames(e.stack) }] },
    };
    const body = `${JSON.stringify({ event_id: eventId, sent_at: now.toISOString() })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}\n`;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3_000);
    try {
      await fetch(dsn.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=rp-report/1.0, sentry_key=${dsn.key}` },
        body,
        signal: ctl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Monitoring must never break the request or job that failed.
  }
}
