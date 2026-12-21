import { createPublicKey, createVerify, type JsonWebKey } from "node:crypto";
import type { GoogleProfile } from "./google-auth";

/**
 * T41: "Continue with Google" in the Android app. `google_sign_in` returns a Google ID token whose audience is our web
 * OAuth client (serverClientId). It is verified here (RS256 against Google's JWKS, issuer, audience, expiry) and the
 * profile then goes through the same `resolveGoogleUser` as the web flow. Nothing in the token is trusted before that.
 */
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);
const SKEW_S = 60;

type Jwk = JsonWebKey & { kid?: string };
type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export type GoogleTokenDeps = { audiences: string[]; fetchFn?: Fetch; nowMs?: () => number };

let cache: { keys: Jwk[]; until: number; fetchedAt: number } | null = null;
/** Test hook. */
export const resetGoogleKeyCache = () => { cache = null; };

/**
 * An unknown `kid` forces a refetch (Google rotates its keys), but at most once a minute: otherwise every forged token with a random kid
 * (the google-mobile sign-in is unauthenticated) would make this server call Google's JWKS endpoint again.
 */
export const FORCED_REFETCH_MS = 60_000;

async function keys(fetchFn: Fetch, now: number, force: boolean): Promise<Jwk[]> {
  if (cache && cache.until > now && (!force || now - cache.fetchedAt < FORCED_REFETCH_MS)) return cache.keys;
  const res = await fetchFn(JWKS_URL);
  if (!res.ok) throw new Error("google jwks unavailable");
  const body = (await res.json()) as { keys?: Jwk[] };
  cache = { keys: Array.isArray(body.keys) ? body.keys : [], until: now + 60 * 60_000, fetchedAt: now };
  return cache.keys;
}

const part = (s: string | undefined) => {
  try { return JSON.parse(Buffer.from(s ?? "", "base64url").toString("utf8")) as Record<string, unknown>; } catch { return null; }
};

/** The verified Google profile, or null for any invalid, expired or foreign token. */
export async function verifyGoogleIdToken(idToken: unknown, d: GoogleTokenDeps): Promise<GoogleProfile | null> {
  if (typeof idToken !== "string" || idToken.length > 4096 || d.audiences.length === 0) return null;
  const [h, p, sig] = idToken.split(".");
  const head = part(h), claims = part(p);
  if (!head || !claims || !sig || head.alg !== "RS256" || typeof head.kid !== "string") return null;
  const fetchFn = d.fetchFn ?? (fetch as unknown as Fetch);
  const now = (d.nowMs ?? Date.now)();
  let jwk = (await keys(fetchFn, now, false)).find((k) => k.kid === head.kid);
  if (!jwk) jwk = (await keys(fetchFn, now, true)).find((k) => k.kid === head.kid); // Google rotated its keys
  if (!jwk) return null;
  let ok = false;
  try {
    ok = createVerify("RSA-SHA256").update(`${h}.${p}`).verify(createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(sig, "base64url"));
  } catch { return null; }
  if (!ok) return null;
  const sec = Math.floor(now / 1000);
  if (!ISSUERS.has(String(claims.iss))) return null;
  if (typeof claims.aud !== "string" || !d.audiences.includes(claims.aud)) return null;
  if (typeof claims.exp !== "number" || claims.exp + SKEW_S < sec) return null;
  if (typeof claims.iat === "number" && claims.iat - SKEW_S > sec) return null;
  return { email: claims.email, email_verified: claims.email_verified === true || claims.email_verified === "true", name: claims.name };
}

/** Accepted audiences: the web OAuth client (what the app passes as serverClientId) plus any extra ids. */
export function googleMobileAudiences(env: Record<string, string | undefined> = process.env): string[] {
  return [env.AUTH_GOOGLE_ID, ...(env.AUTH_GOOGLE_MOBILE_AUDIENCES ?? "").split(",")].map((s) => s?.trim() ?? "").filter(Boolean);
}
