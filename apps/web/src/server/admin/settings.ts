import { z } from "zod";
import { systemClock } from "@rp/core";
import type { Db } from "../db";
import { HttpError } from "../http";
import type { Actor } from "../session";
import { staffAudit } from "./common";

/** Site switches an admin can flip without a deploy. Each field is one row in `site_settings`. */
export const settingsShape = {
  banner: z.object({ text: z.string().trim().min(3).max(300), tone: z.enum(["info", "warning"]) }).nullable(),
  registrationOpen: z.boolean(),
  postsNeedApproval: z.boolean(),
};
export const settingsPatch = z.object(settingsShape).partial().strict();
export type SiteSettings = { [K in keyof typeof settingsShape]: z.infer<(typeof settingsShape)[K]> };
export const DEFAULT_SETTINGS: SiteSettings = { banner: null, registrationOpen: true, postsNeedApproval: false };

type SettingsDb = Partial<Pick<Db, "siteSetting">>;

/** Reads all settings; unknown or invalid rows fall back to defaults (a bad row never breaks the site). */
export async function readSiteSettings(db: SettingsDb): Promise<SiteSettings> {
  if (!db.siteSetting) return { ...DEFAULT_SETTINGS };
  const rows = await db.siteSetting.findMany({ select: { key: true, value: true } });
  const out: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    const k = r.key as keyof SiteSettings;
    if (!(k in settingsShape)) continue;
    const parsed = settingsShape[k].safeParse(r.value);
    if (parsed.success) (out as Record<string, unknown>)[k] = parsed.data;
  }
  return out;
}

const TTL_MS = 30_000;
let cache: { at: number; value: SiteSettings } | null = null;

/** Cached for 30 s per server process (layout and hot paths call this on every request). Errors return the defaults. */
export async function siteSettings(db: SettingsDb, now = systemClock.now()): Promise<SiteSettings> {
  if (cache && now.getTime() - cache.at < TTL_MS) return cache.value;
  try {
    const value = await readSiteSettings(db);
    cache = { at: now.getTime(), value };
    return value;
  } catch {
    return cache?.value ?? { ...DEFAULT_SETTINGS };
  }
}
export const resetSettingsCache = () => { cache = null; };

/** New accounts (password or Google) are refused while an admin has closed sign-ups. */
export async function assertRegistrationOpen(db: SettingsDb) {
  if (!(await siteSettings(db)).registrationOpen) throw new HttpError(403, "registration_closed", "New sign-ups are paused right now. Please try again later.");
}

export async function updateSiteSettings(db: Db, actor: Actor, patch: z.infer<typeof settingsPatch>) {
  const before = await readSiteSettings(db);
  const keys = Object.keys(patch) as (keyof SiteSettings)[];
  if (!keys.length) return before;
  await db.$transaction([
    ...keys.map((key) => db.siteSetting.upsert({
      where: { key },
      create: { key, value: (patch[key] ?? null) as never, updatedById: actor.id },
      update: { value: (patch[key] ?? null) as never, updatedById: actor.id },
    })),
    db.auditLog.create({ data: staffAudit(actor, "site.settings.update", "SiteSetting", keys.join(",").slice(0, 64), { before: pick(before, keys), after: patch } as never) }),
  ]);
  resetSettingsCache();
  return { ...before, ...patch };
}
const pick = (s: SiteSettings, keys: (keyof SiteSettings)[]) => Object.fromEntries(keys.map((k) => [k, s[k]]));
