import { z } from "zod";
import type { PrismaClient } from "@rp/db";
import { MARKETPLACE_CODES, isMarketplaceCode, type MarketplaceCode } from "./amazon";
import { aiConfigured } from "./ai";
import { creatorsCredentials } from "./creators-api";

export const SETTINGS_ID = "global";

export interface ImportSettings {
  enabled: boolean;
  officialApiEnabled: boolean;
  scraperEnabled: boolean;
  aiEnhanceEnabled: boolean;
  geminiDailyLimit: number;
  sellerDailyLimit: number;
  appendPartnerTag: boolean;
  partnerTags: Partial<Record<MarketplaceCode, string>>;
  updatedAt: string | null;
}

export const DEFAULT_SETTINGS: ImportSettings = {
  enabled: true,
  officialApiEnabled: true,
  scraperEnabled: true,
  aiEnhanceEnabled: true,
  geminiDailyLimit: 20,
  sellerDailyLimit: 25,
  appendPartnerTag: false,
  partnerTags: {},
  updatedAt: null,
};

const TAG_RE = /^[A-Za-z0-9][A-Za-z0-9-]{1,39}$/;

function cleanTags(raw: unknown): Partial<Record<MarketplaceCode, string>> {
  const out: Partial<Record<MarketplaceCode, string>> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isMarketplaceCode(k) && typeof v === "string" && TAG_RE.test(v.trim())) out[k] = v.trim();
  }
  return out;
}

type Db = Pick<PrismaClient, "productImportSettings">;

export async function getImportSettings(db: Db): Promise<ImportSettings> {
  const row = await db.productImportSettings.findUnique({ where: { id: SETTINGS_ID } });
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    enabled: row.enabled,
    officialApiEnabled: row.officialApiEnabled,
    scraperEnabled: row.scraperEnabled,
    aiEnhanceEnabled: row.aiEnhanceEnabled,
    geminiDailyLimit: row.geminiDailyLimit,
    sellerDailyLimit: row.sellerDailyLimit,
    appendPartnerTag: row.appendPartnerTag,
    partnerTags: cleanTags(row.partnerTags),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const settingsInput = z.object({
  enabled: z.boolean(),
  officialApiEnabled: z.boolean(),
  scraperEnabled: z.boolean(),
  aiEnhanceEnabled: z.boolean(),
  geminiDailyLimit: z.number().int().min(0).max(10_000),
  sellerDailyLimit: z.number().int().min(1).max(1_000),
  appendPartnerTag: z.boolean(),
  partnerTags: z
    .record(z.string(), z.string().trim().max(40))
    .refine((r) => Object.keys(r).every(isMarketplaceCode), "Unknown marketplace")
    .refine((r) => Object.values(r).every((v) => v === "" || TAG_RE.test(v)), "Associate tags may only contain letters, digits and dashes"),
});
export type SettingsInput = z.infer<typeof settingsInput>;

/** Saves the policy and writes an audit row in one transaction. */
export async function updateImportSettings(db: PrismaClient, actorId: string, input: SettingsInput): Promise<ImportSettings> {
  const partnerTags = cleanTags(Object.fromEntries(Object.entries(input.partnerTags).filter(([, v]) => v !== "")));
  const data = { ...input, partnerTags, updatedById: actorId };
  await db.$transaction(async (tx) => {
    await tx.productImportSettings.upsert({ where: { id: SETTINGS_ID }, create: { id: SETTINGS_ID, ...data }, update: data });
    await tx.auditLog.create({
      data: {
        actorType: "STAFF",
        actorId,
        action: "product_import.settings_update",
        entityType: "ProductImportSettings",
        entityId: SETTINGS_ID,
        metadata: { ...input, partnerTags: Object.keys(partnerTags) },
      },
    });
  });
  return getImportSettings(db);
}

/** Which providers are configured in env. Booleans and marketplace codes only: secret values never leave the server. */
export function providerStatus(env: Record<string, string | undefined> = process.env) {
  const ai = aiConfigured(env);
  return {
    creatorsApiMarketplaces: MARKETPLACE_CODES.filter((m) => creatorsCredentials(m, env) !== null),
    scraperApi: !!env.SCRAPER_API_KEY?.trim(),
    gemini: ai.gemini,
    geminiModel: ai.geminiModel,
    groq: ai.groq,
  };
}
export type ProviderStatus = ReturnType<typeof providerStatus>;
