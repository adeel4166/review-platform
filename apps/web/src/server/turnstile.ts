import { HttpError } from "./http";

/**
 * Cloudflare Turnstile bot check (Sprint 1) for sign-up, posts, reviews and public notices. Off unless both TURNSTILE_SITE_KEY
 * and TURNSTILE_SECRET_KEY are set, so local development and CI work without it. The token is checked once with Cloudflare;
 * a missing or rejected token is a 400 "captcha_failed". If Cloudflare cannot be reached the request is allowed (rate limits still apply).
 */
export const turnstileSiteKey = (): string | null =>
  process.env.TURNSTILE_SITE_KEY?.trim() && process.env.TURNSTILE_SECRET_KEY?.trim() ? process.env.TURNSTILE_SITE_KEY.trim() : null;

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(token: unknown, ip: string | null, fetcher: typeof fetch = fetch): Promise<void> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !turnstileSiteKey()) return;
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) {
    throw new HttpError(400, "captcha_failed", "Please complete the security check and try again");
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5_000);
  let ok = true;
  try {
    const res = await fetcher(VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: ctl.signal,
    });
    if (res.ok) ok = ((await res.json()) as { success?: boolean }).success === true;
  } catch {
    ok = true; // fail open on a Cloudflare outage: rate limits and moderation still protect the forms
  } finally {
    clearTimeout(timer);
  }
  if (!ok) throw new HttpError(400, "captcha_failed", "The security check failed. Please try again");
}
