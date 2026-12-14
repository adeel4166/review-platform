import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { chromium, request, type FullConfig } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_STATE, apiSignIn, completeProfile, enrolTwoFactor } from "./helpers";

/**
 * Staff routes require two-step verification, which the seeded admin does not have. Enrols it once through the real setup
 * wizard (no bypass, DEF-LIVE-05) and saves the verified session for every spec. CI runs Playwright several times against
 * one database, so a still-valid saved session is reused.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]!.use.baseURL!;

  if (existsSync(ADMIN_STATE)) {
    const api = await request.newContext({ baseURL, storageState: ADMIN_STATE });
    const ok = (await api.get("/api/admin/moderation")).ok();
    await api.dispose();
    if (ok) return;
  }

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL });
    await apiSignIn(context.request, ADMIN_EMAIL, ADMIN_PASSWORD);
    await completeProfile(context.request);
    await enrolTwoFactor(await context.newPage(), ADMIN_PASSWORD);
    mkdirSync(dirname(ADMIN_STATE), { recursive: true });
    await context.storageState({ path: ADMIN_STATE });
  } catch (e) {
    throw new Error("Admin 2FA setup failed. The suite needs a freshly seeded database (the admin must not have 2FA yet).", { cause: e });
  } finally {
    await browser.close();
  }
}
