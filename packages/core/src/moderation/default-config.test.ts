import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODERATION_CONFIG_RAW, DEFAULT_MODERATION_CONFIG_VERSION, defaultModerationConfig, moderationConfigChecksum } from "./default-config";
import { baseConfigRaw } from "./test-config";

const migration = readFileSync(fileURLToPath(new URL("../../../db/prisma/migrations/20270606000000_default_moderation_config/migration.sql", import.meta.url)), "utf8");

describe("default moderation config (QA C1)", () => {
  it("passes validation and hard floors", () => {
    expect(defaultModerationConfig().version).toBe(DEFAULT_MODERATION_CONFIG_VERSION);
  });
  it("keeps the documented thresholds", () => {
    const strip = (raw: object): Record<string, unknown> => {
      const copy: Record<string, unknown> = { ...raw };
      delete copy.version;
      delete copy.policyVersion;
      return copy;
    };
    const doc = strip(baseConfigRaw());
    const def = strip(DEFAULT_MODERATION_CONFIG_RAW);
    expect(def).toEqual(doc);
  });
  it("the migration inserts exactly this config, with its checksum", () => {
    expect(migration).toContain(moderationConfigChecksum(DEFAULT_MODERATION_CONFIG_RAW));
    expect(migration).toContain(`'${DEFAULT_MODERATION_CONFIG_VERSION}'`);
    expect(migration).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM `moderation_configs` WHERE `status` = 'ACTIVE'\)/);
  });
});
