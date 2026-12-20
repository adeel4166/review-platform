import { z } from "zod";
import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import { categoryFromUrl, fetchListPage, LIST_TYPES, listUrl, PRESET_CATEGORIES, type ListType, type TrendingCategory } from "./amazon-list";

const MARKET = "US";
const SETTING = "trending_categories";
const custom = z.array(z.object({ key: z.string(), label: z.string(), path: z.string() })).catch([]);

export const refreshInput = z.object({ categoryKey: z.string().min(1).max(64), list: z.enum(LIST_TYPES), page: z.union([z.literal(1), z.literal(2)]) }).strict();
export const categoryInput = z.object({ url: z.string().trim().min(1).max(500) }).strict();

async function customCategories(db: Db): Promise<TrendingCategory[]> {
  const row = await db.siteSetting.findUnique({ where: { key: SETTING } });
  return custom.parse(row?.value ?? []);
}

export async function listCategories(db: Db): Promise<(TrendingCategory & { custom: boolean })[]> {
  const mine = await customCategories(db);
  return [...PRESET_CATEGORIES.map((c) => ({ ...c, custom: false })), ...mine.map((c) => ({ ...c, custom: true }))];
}

async function saveCustom(db: Db, actorId: string, value: TrendingCategory[]) {
  const data = value.map(({ key, label, path }) => ({ key, label, path }));
  await db.siteSetting.upsert({ where: { key: SETTING }, create: { key: SETTING, value: data, updatedById: actorId }, update: { value: data, updatedById: actorId } });
}

export async function addCategory(db: Db, actorId: string, url: string): Promise<TrendingCategory> {
  const c = categoryFromUrl(url);
  if (!c) throw new HttpError(400, "validation_error", "Paste a link to an amazon.com Best Sellers or Movers & Shakers page.");
  if (PRESET_CATEGORIES.some((p) => p.key === c.key)) return c;
  const mine = (await customCategories(db)).filter((m) => m.key !== c.key);
  if (mine.length >= 20) throw new HttpError(400, "validation_error", "You can add up to 20 categories. Remove one first.");
  await saveCustom(db, actorId, [...mine, c]);
  return c;
}

export async function removeCategory(db: Db, actorId: string, key: string) {
  await saveCustom(db, actorId, (await customCategories(db)).filter((m) => m.key !== key));
}

/** One list page: insert new products, update rank/price of known ones (no duplicates: unique key). */
export async function refreshPage(db: Db, input: z.infer<typeof refreshInput>, fetchPage: typeof fetchListPage = fetchListPage) {
  const category = (await listCategories(db)).find((c) => c.key === input.categoryKey);
  if (!category) throw new HttpError(404, "not_found", "That category no longer exists.");
  const items = await fetchPage(listUrl(category.path, input.list, input.page), input.page);
  const scope = { marketplace: MARKET, listType: input.list, categoryKey: category.key };
  const known = new Map(
    (await db.trendingProduct.findMany({ where: { ...scope, externalId: { in: items.map((i) => i.externalId) } }, select: { externalId: true, rankPosition: true } }))
      .map((k) => [k.externalId, k.rankPosition]),
  );
  const lastScrapedAt = systemClock.now();
  for (const { externalId, ...data } of items) {
    await db.trendingProduct.upsert({
      where: { marketplace_listType_categoryKey_externalId: { ...scope, externalId } },
      create: { ...scope, externalId, ...data, lastScrapedAt },
      update: { ...data, previousRank: known.get(externalId) ?? null, lastScrapedAt },
    });
  }
  return { found: items.length, added: items.length - known.size, updated: known.size };
}

/** The newest run of one list, each product flagged when the platform already sells it (same ASIN in a buy link). */
export async function trendingList(db: Db, categoryKey: string, list: ListType) {
  const rows = await db.trendingProduct.findMany({ where: { marketplace: MARKET, listType: list, categoryKey }, orderBy: { lastScrapedAt: "desc" }, take: 300 });
  const newest = rows[0]?.lastScrapedAt ?? null;
  // Page 1 and 2 are fetched a moment apart; anything much older has dropped off the list.
  const current = newest ? rows.filter((r) => newest.getTime() - r.lastScrapedAt.getTime() < 30 * 60_000) : [];
  const firstRun = rows.reduce<number>((min, r) => Math.min(min, r.firstSeenAt.getTime()), Infinity);
  const listed = current.length
    ? await db.product.findMany({ where: { OR: current.map((r) => ({ purchaseUrl: { contains: r.externalId } })) }, select: { slug: true, purchaseUrl: true } })
    : [];
  const items = current
    .sort((a, b) => a.rankPosition - b.rankPosition)
    .map((r) => ({
      asin: r.externalId,
      title: r.title,
      price: r.price,
      rating: r.rating,
      imageUrl: r.imageUrl,
      rank: r.rankPosition,
      previousRank: r.previousRank,
      isNew: r.firstSeenAt.getTime() - firstRun > 30 * 60_000 && systemClock.now().getTime() - r.firstSeenAt.getTime() < 48 * 3600_000,
      addedSlug: listed.find((p) => p.purchaseUrl?.includes(r.externalId))?.slug ?? null,
    }));
  const stale = !newest || systemClock.now().getTime() - newest.getTime() > 24 * 3600_000;
  return { items, updatedAt: newest, stale };
}
