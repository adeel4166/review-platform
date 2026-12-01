import { addMs, systemClock } from "@rp/core";
import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { getImportSettings, providerStatus, settingsInput, updateImportSettings } from "@/server/product-import/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Admin: Amazon import policy, provider status (configured yes/no only) and the last 24 h of activity. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const since = addMs(systemClock.now(), -DAY_MS);
    // Each query starts inside a promise chain so a synchronous client error can never leave a sibling rejection unhandled.
    const [settings, grouped, recent] = await Promise.all([
      Promise.resolve().then(() => getImportSettings(db)),
      Promise.resolve().then(() => db.productImportLog.groupBy({ by: ["status", "aiProvider", "source"], where: { createdAt: { gte: since } }, _count: { _all: true } })),
      Promise.resolve().then(() => db.productImportLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true, asin: true, marketplace: true, source: true, aiProvider: true, status: true, errorCode: true, durationMs: true, createdAt: true,
          seller: { select: { id: true, name: true } },
        },
      })),
    ]);
    const stats = { total: 0, success: 0, failed: 0, gemini: 0, groq: 0, creatorsApi: 0, scraperApi: 0, direct: 0 };
    for (const g of grouped) {
      const n = g._count._all;
      stats.total += n;
      if (g.status === "SUCCESS") stats.success += n; else stats.failed += n;
      if (g.aiProvider === "GEMINI") stats.gemini += n;
      if (g.aiProvider === "GROQ") stats.groq += n;
      if (g.source === "CREATORS_API") stats.creatorsApi += n;
      if (g.source === "SCRAPER_API") stats.scraperApi += n;
      if (g.source === "DIRECT") stats.direct += n;
    }
    return json({
      settings,
      providers: providerStatus(),
      stats,
      recent: recent.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    });
  });
}

/** Admin: replace the import policy (audited). API keys are not accepted here; they stay in the server environment. */
export async function PUT(req: Request) {
  return handle(async () => {
    const actor = await requireAdmin();
    const input = settingsInput.parse(await readJson(req));
    const settings = await updateImportSettings(db, actor.id, input);
    return json({ settings });
  });
}
