import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Signed, one-time seller review invitations (Sprint 1). Before this, anyone could add `?invite=1` and get the "Invited by the
 * business" label, which misrepresents reviews (EU UCPD Annex I 23c). Now the label needs a token the seller generated for this
 * product: HMAC-signed, expiring, and its nonce is stored on the review (unique per product), so one link labels one review.
 */
export const INVITE_TTL_MS = 60 * 24 * 60 * 60 * 1000;

function key(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required to sign review invitations");
  return `${secret}:review-invite:v1`;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (payload: string) => createHmac("sha256", key()).update(payload).digest("base64url");

/** Token plus its nonce (review requests store the nonce to see which invitation produced a review). */
export function createInvite(productId: string, now: Date): { token: string; nonce: string } {
  const nonce = randomBytes(12).toString("hex"); // 24 chars, fits Review.inviteNonce VARCHAR(32)
  const payload = b64(JSON.stringify({ p: productId, n: nonce, e: now.getTime() + INVITE_TTL_MS }));
  return { token: `${payload}.${sign(payload)}`, nonce };
}

export function createInviteToken(productId: string, now: Date): string {
  return createInvite(productId, now).token;
}

/** The nonce when the token is genuine, for this product and not expired; otherwise null (the review is then simply not labelled). */
export function verifyInviteToken(token: string | undefined | null, productId: string, now: Date): string | null {
  if (!token || token.length > 400) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return null;
  }
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const v = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { p?: unknown; n?: unknown; e?: unknown };
    if (v.p !== productId || typeof v.n !== "string" || !/^[a-f0-9]{24}$/.test(v.n) || typeof v.e !== "number" || v.e <= now.getTime()) return null;
    return v.n;
  } catch {
    return null;
  }
}
