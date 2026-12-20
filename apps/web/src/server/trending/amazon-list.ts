import { load } from "cheerio";
import { HttpError } from "../http";

/** Reads one Amazon (US) Best Sellers or Movers & Shakers page through ScraperAPI. Parsing only; no database here. */
export const LIST_TYPES = ["BEST", "MOVERS"] as const;
export type ListType = (typeof LIST_TYPES)[number];

export interface TrendingCategory { key: string; label: string; path: string }

export const PRESET_CATEGORIES: readonly TrendingCategory[] = [
  { key: "electronics", label: "Electronics", path: "electronics" },
  { key: "kitchen", label: "Kitchen & Dining", path: "kitchen" },
  { key: "home-garden", label: "Home & Kitchen", path: "home-garden" },
  { key: "beauty", label: "Beauty", path: "beauty" },
  { key: "hpc", label: "Health & Household", path: "hpc" },
  { key: "toys-and-games", label: "Toys & Games", path: "toys-and-games" },
  { key: "sporting-goods", label: "Sports & Outdoors", path: "sporting-goods" },
  { key: "pet-supplies", label: "Pet Supplies", path: "pet-supplies" },
];

export function listUrl(path: string, list: ListType, page: 1 | 2): string {
  const base = list === "BEST" ? "bestsellers" : "movers-and-shakers";
  return `https://www.amazon.com/gp/${base}/${path}${page === 2 ? "?pg=2" : ""}`;
}

/** A pasted Amazon list link ("…/zgbs/electronics/172282") becomes a category; null when it is not one. */
export function categoryFromUrl(input: string): TrendingCategory | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (!/^(www\.)?amazon\.com$/i.test(u.hostname)) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  const at = parts.findIndex((p) => /^(zgbs|bestsellers|movers-and-shakers)$/i.test(p));
  if (at < 0) return null;
  const rest = parts.slice(at + 1).filter((p) => !p.startsWith("ref=")).slice(0, 2);
  if (!rest.length || rest.some((p) => !/^[a-z0-9-]{1,40}$/i.test(p))) return null;
  const named = at > 0 ? parts[0]!.replace(/^Best-Sellers-?/i, "") : "";
  const label = (named || rest.join(" ")).replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 60);
  return { key: rest.join("-").toLowerCase().slice(0, 64), label, path: rest.join("/") };
}

export interface ListItem { externalId: string; title: string; price: string | null; rating: number | null; imageUrl: string | null; rankPosition: number }

export function parseListPage(html: string, page: 1 | 2): ListItem[] {
  const $ = load(html);
  let cards = $("[id='gridItemRoot']");
  if (!cards.length) cards = $(".zg-item-immersion, .zg-grid-general-faceout");
  const seen = new Set<string>();
  const items: ListItem[] = [];
  cards.each((i, el) => {
    const card = $(el);
    const own = card.attr("data-asin") || card.find("[data-asin]").first().attr("data-asin") || "";
    const asin = (/^[A-Z0-9]{10}$/.test(own) ? own : /\/dp\/([A-Z0-9]{10})/.exec(card.find("a[href*='/dp/']").first().attr("href") ?? "")?.[1]) ?? "";
    const img = card.find("img").first();
    const title = (img.attr("alt") || card.find("a[href*='/dp/'] span").first().text()).replace(/\s+/g, " ").trim().slice(0, 300);
    if (!asin || !title || seen.has(asin)) return;
    seen.add(asin);
    const rank = Number(/#\s?(\d+)/.exec(card.find(".zg-bdg-text").first().text())?.[1]);
    const rating = Number.parseFloat(/([\d.]+) out of 5/.exec(card.find(".a-icon-alt").first().text())?.[1] ?? "");
    const price = card.find("[class*='p13n-sc-price'], .a-price .a-offscreen, .a-color-price").first().text().trim().slice(0, 40);
    const src = img.attr("src") ?? "";
    items.push({
      externalId: asin,
      title,
      price: /\d/.test(price) ? price : null,
      rating: rating >= 0 && rating <= 5 ? rating : null,
      imageUrl: src.startsWith("https://") && src.length <= 500 ? src : null,
      rankPosition: rank > 0 ? rank : (page - 1) * 50 + i + 1,
    });
  });
  return items;
}

export async function fetchListPage(url: string, page: 1 | 2, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): Promise<ListItem[]> {
  const key = env.SCRAPER_API_KEY?.trim();
  if (!key) throw new HttpError(503, "scraper_missing", "SCRAPER_API_KEY is not set on the server.");
  const u = new URL("https://api.scraperapi.com/");
  u.searchParams.set("api_key", key);
  u.searchParams.set("url", url);
  u.searchParams.set("render", "true");
  u.searchParams.set("country_code", "us");
  // Stays under the web server's 60s timeout; the page loads one list page per request.
  const res = await fetchImpl(u, { signal: AbortSignal.timeout(55_000) }).catch(() => null);
  if (!res) throw new HttpError(504, "timeout", "Amazon took too long to respond. Please try again.");
  if (res.status === 401 || res.status === 403) throw new HttpError(502, "scraper_auth", "ScraperAPI rejected the request (check the key or remaining credits).");
  if (!res.ok) throw new HttpError(502, "fetch_failed", `Could not read the Amazon page (HTTP ${res.status}). Please try again.`);
  const items = parseListPage(await res.text(), page);
  if (!items.length) throw new HttpError(502, "no_products", "No products were found on that page. Amazon may have blocked it or changed the layout.");
  return items;
}
