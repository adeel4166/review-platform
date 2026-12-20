import { AMAZON_IMAGE_ORIGINS } from "./product-import/hosts";

/** Security response headers + nonce CSP. Edge-safe. Used by src/middleware.ts. */
export function storageOrigin(env: Record<string, string | undefined> = process.env): string {
  const raw = env.S3_PUBLIC_ENDPOINT ?? env.S3_ENDPOINT ?? "";
  try {
    return raw ? new URL(raw).origin : "";
  } catch {
    return "";
  }
}

/** Read-only review widgets under /embed/ are meant to be framed by sellers' own sites; every other page refuses framing. */
export const isEmbedPath = (pathname: string) => pathname.startsWith("/embed/");

export function buildCsp(nonce: string, opts: { dev?: boolean; storage?: string; embeddable?: boolean } = {}): string {
  const dev = opts.dev ?? process.env.NODE_ENV !== "production";
  const storage = [opts.storage ?? storageOrigin(), process.env.MEDIA_PUBLIC_STORE === "cloudinary" ? "https://res.cloudinary.com" : ""].filter(Boolean).join(" ");
  const media = ["'self'", storage, "data:", "blob:"].filter(Boolean).join(" ");
  // Amazon's image CDN: the seller "Import from Amazon" preview shows candidate photos before they are re-hosted.
  // Paddle Billing overlay checkout (seller subscriptions): Paddle.js talks to *.paddle.com and opens its checkout in an iframe.
  const paddle = process.env.PADDLE_API_KEY?.trim() ? " https://*.paddle.com" : "";
  const turnstile = process.env.TURNSTILE_SITE_KEY?.trim() ? " https://challenges.cloudflare.com" : "";
  // lh3.googleusercontent.com: profile photos of people who signed in with Google.
  const images = [media, ...AMAZON_IMAGE_ORIGINS, "https://i5.walmartimages.com", "https://lh3.googleusercontent.com"].join(" ") + paddle;
  return [
    "default-src 'self'",
    // 'strict-dynamic' lets nonce'd Next scripts load their chunks; dev needs eval for React refresh.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'`, // Tailwind/Next inline styles; scripts are the XSS-critical part
    `img-src ${images}`,
    `media-src 'self' ${storage}`.trim(),
    `connect-src 'self' ${storage}${paddle}${dev ? " ws: wss:" : ""}`.trim().replace(/  +/g, " "),
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Own pages (Seller Hub widget previews of /embed/*), Cloudflare Turnstile's bot-check iframe (server/turnstile.ts) and
    // Paddle's checkout iframe, the last two only when switched on.
    `frame-src 'self'${turnstile}${paddle}`,
    opts.embeddable ? "frame-ancestors *" : "frame-ancestors 'none'",
  ].join("; ");
}

export function securityHeaders(nonce: string, pathname = "/", env: Record<string, string | undefined> = process.env): Record<string, string> {
  const https = (env.APP_URL ?? "").trim().toLowerCase().startsWith("https://");
  const embeddable = isEmbedPath(pathname);
  return {
    "Content-Security-Policy": buildCsp(nonce, { embeddable }),
    "X-Content-Type-Options": "nosniff",
    ...(embeddable ? {} : { "X-Frame-Options": "DENY" }),
    "Referrer-Policy": pathname.startsWith("/api/media") || pathname.includes("/media") ? "no-referrer" : "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    // SEC-LIVE-09: emit HSTS whenever served behind HTTPS (APP_URL=https://...).
    ...(https ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } : {}),
  };
}
