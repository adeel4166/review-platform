import { z } from "zod";
import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { MARKETPLACES, MARKETPLACE_CODES } from "../product-import/amazon";
import { getImportSettings } from "../product-import/settings";
import { affiliateTags } from "../pricing";
import { staffAudit } from "./common";

/**
 * Our Amazon Associates tags, managed by an admin. Stored as one `site_settings` row (`affiliate_tags`: { "amazon.com": "tag-20" }),
 * so a change needs no deploy and reaches every product at once: the tag is added when a shopper clicks Buy, not saved in the link.
 * Priority per storefront: admin tag > Product import "partner tag" > env `AFFILIATE_AMAZON_TAGS`.
 */
export const AFFILIATE_KEY = "affiliate_tags";
export const STOREFRONT_DOMAINS: readonly string[] = MARKETPLACE_CODES.map((c) => MARKETPLACES[c].domain);

const TAG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/;
export const affiliateTagInput = z.object({
  domain: z.string().trim().toLowerCase().refine((d) => STOREFRONT_DOMAINS.includes(d), "Choose an Amazon storefront"),
  tag: z.string().trim().regex(TAG_RE, "Use 2-64 letters, numbers, dots, dashes or underscores (e.g. mystore-20)"),
}).strict();
export const affiliateTagDelete = z.object({ domain: affiliateTagInput.shape.domain }).strict();

type TagDb = Pick<Db, "siteSetting" | "productImportSettings">;

/** The admin-managed tags only; a malformed row yields what is valid. */
export async function readAdminTags(db: Pick<Db, "siteSetting">): Promise<Record<string, string>> {
  const row = await db.siteSetting.findUnique({ where: { key: AFFILIATE_KEY }, select: { value: true } });
  const out: Record<string, string> = {};
  if (row && row.value && typeof row.value === "object" && !Array.isArray(row.value)) {
    for (const [d, t] of Object.entries(row.value as Record<string, unknown>)) {
      if (STOREFRONT_DOMAINS.includes(d) && typeof t === "string" && TAG_RE.test(t)) out[d] = t;
    }
  }
  return out;
}

async function importTags(db: Pick<Db, "productImportSettings">): Promise<Record<string, string>> {
  const s = await getImportSettings(db);
  const out: Record<string, string> = {};
  for (const [code, tag] of Object.entries(s.partnerTags)) if (tag) out[MARKETPLACES[code as keyof typeof MARKETPLACES].domain] = tag;
  return out;
}

const TTL_MS = 30_000;
let cache: { at: number; value: Map<string, string> } | null = null;
export const resetAffiliateCache = () => { cache = null; };

/**
 * The tags to put on Amazon buy links right now (storefront domain -> tag), cached 30 s per server process. A database problem
 * never breaks the Buy button: it falls back to the last good value, or to the environment tags.
 */
export async function effectiveAffiliateTags(db: Partial<TagDb>, env: Record<string, string | undefined> = process.env, now = systemClock.now()): Promise<Map<string, string>> {
  if (cache && now.getTime() - cache.at < TTL_MS) return cache.value;
  try {
    const merged = new Map(affiliateTags(env));
    for (const [d, t] of Object.entries(await importTags(db as TagDb))) merged.set(d, t);
    for (const [d, t] of Object.entries(await readAdminTags(db as TagDb))) merged.set(d, t);
    cache = { at: now.getTime(), value: merged };
    return merged;
  } catch {
    return cache?.value ?? new Map(affiliateTags(env));
  }
}

export type TagSourceName = "admin" | "import" | "env" | null;

/** One row per Amazon storefront for the admin page: what is set where, and which one wins. */
export async function affiliateOverview(db: TagDb, env: Record<string, string | undefined> = process.env) {
  const [admin, imp] = await Promise.all([readAdminTags(db), importTags(db)]);
  const fromEnv = affiliateTags(env);
  return MARKETPLACE_CODES.map((code) => {
    const { domain, label } = MARKETPLACES[code];
    const a = admin[domain] ?? null, i = imp[domain] ?? null, e = fromEnv.get(domain) ?? null;
    const source: TagSourceName = a ? "admin" : i ? "import" : e ? "env" : null;
    return { code, domain, label, adminTag: a, importTag: i, envTag: e, effective: a ?? i ?? e ?? null, source };
  });
}

async function writeTags(db: Db, actor: Actor, next: Record<string, string>, action: string, domain: string, before: string | null, after: string | null) {
  await db.$transaction([
    db.siteSetting.upsert({
      where: { key: AFFILIATE_KEY },
      create: { key: AFFILIATE_KEY, value: next, updatedById: actor.id },
      update: { value: next, updatedById: actor.id },
    }),
    db.auditLog.create({ data: staffAudit(actor, action, "SiteSetting", AFFILIATE_KEY, { domain, before, after }) }),
  ]);
  resetAffiliateCache();
}

/** Add or change the tag for one storefront. */
export async function setAffiliateTag(db: Db, actor: Actor, input: z.infer<typeof affiliateTagInput>) {
  const current = await readAdminTags(db);
  const before = current[input.domain] ?? null;
  if (before === input.tag) return { domain: input.domain, tag: input.tag, changed: false };
  await writeTags(db, actor, { ...current, [input.domain]: input.tag }, before ? "affiliate.tag.update" : "affiliate.tag.create", input.domain, before, input.tag);
  return { domain: input.domain, tag: input.tag, changed: true };
}

/** Remove the admin tag of one storefront (links then use the Product import tag or env tag, or none). */
export async function deleteAffiliateTag(db: Db, actor: Actor, input: z.infer<typeof affiliateTagDelete>) {
  const current = await readAdminTags(db);
  const before = current[input.domain];
  if (!before) throw new HttpError(404, "not_found", "No admin tag is set for that storefront");
  const { [input.domain]: _removed, ...rest } = current;
  void _removed;
  await writeTags(db, actor, rest, "affiliate.tag.delete", input.domain, before, null);
  return { domain: input.domain, deleted: true };
}
