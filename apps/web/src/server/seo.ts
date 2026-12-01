import { appUrl } from "@rp/core";

/** Absolute site origin for canonical links, sitemaps and structured data. Comes from APP_URL only (never the request Host). */
export function siteUrl(): string | null {
  try { return appUrl(); } catch { return null; }
}

/** Absolute URL for a path, or the path itself when no origin is configured. */
export const absoluteUrl = (path: string) => `${siteUrl() ?? ""}${path}`;

/** Plain-text excerpt for meta descriptions (no markup, single line, <= 160 chars on a word boundary). */
export function excerpt(text: string | null | undefined, max = 160): string | undefined {
  const s = (text ?? "").replace(/\s+/g, " ").trim();
  if (!s) return undefined;
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30))}…`;
}

/** Serialises JSON-LD safely for a <script> tag (no "</script>" break-out). */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
