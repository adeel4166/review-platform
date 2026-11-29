/**
 * Demo-seed guards (LIVE-01). Kept free of any Prisma import so tests can load it without a database.
 * The demo seed creates accounts with a shared password and fake content: it must never run against production.
 */
export interface DemoEnv { NODE_ENV?: string; APP_ENV?: string; DEMO_PASSWORD?: string }

export class DemoSeedRefused extends Error {}

const ALLOWED_APP_ENVS = new Set(["staging", "development", "test"]);

/** Throws (names only, never values) unless APP_ENV is explicitly allow-listed (SEC-LIVE-02), non-production, and DEMO_PASSWORD is set. */
export function assertDemoSeedAllowed(env: DemoEnv): string {
  const norm = (v?: string) => (v ?? "").trim().toLowerCase();
  if (norm(env.NODE_ENV) === "production" || norm(env.APP_ENV) === "production") {
    throw new DemoSeedRefused("seed-demo refuses to run when NODE_ENV or APP_ENV is production");
  }
  const appEnv = norm(env.APP_ENV);
  if (!ALLOWED_APP_ENVS.has(appEnv)) {
    throw new DemoSeedRefused("seed-demo requires APP_ENV in {staging, development, test}");
  }
  const pw = env.DEMO_PASSWORD;
  if (!pw || pw.length < 12) throw new DemoSeedRefused("DEMO_PASSWORD must be set in the environment (at least 12 characters); no default exists");
  return pw;
}
