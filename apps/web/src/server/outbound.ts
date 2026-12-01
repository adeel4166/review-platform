import { HttpError } from "./http";

/** Hosts a store link may never point at: local/internal names and link shorteners that hide the real destination. */
const BLOCKED_HOSTS = /^(localhost|.*\.local|.*\.internal|bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|buff\.ly|cutt\.ly|rb\.gy|shorturl\.at)$/i;
const IP_HOST = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i;

/**
 * Returns the normalised store URL, or null when it is not a safe public web address: http(s) only, a real domain (no IP literals,
 * no local/internal names, no URL shorteners that hide the destination), default port, and no embedded credentials.
 */
export function safeStoreUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let u: URL;
  try { u = new URL(withProto); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes(".") || IP_HOST.test(host) || BLOCKED_HOSTS.test(host)) return null;
  return u.toString();
}

/** Same check for routes that must reject (with a message) instead of silently dropping the link. */
export function requireSafeStoreUrl(raw: string): string {
  const u = safeStoreUrl(raw);
  if (!u) throw new HttpError(400, "invalid_url", "Enter the full public address of the store page (no short links, IP addresses or private sites).");
  return u;
}

/** Crawlers, link previews and monitoring hit buy links too; they must not count as shopper clicks. */
export const isBotUserAgent = (ua: string | null) =>
  !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget|python|httpclient|headless|lighthouse|monitor/i.test(ua);
