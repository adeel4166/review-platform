import { db } from "@/server/db";
import { pageStaff } from "@/server/page-auth";
import { Page, Table, td } from "@/components/admin/console/ui";
import { StoreSearchSettings } from "@/components/admin/console/StoreSearchSettings";
import { usageReport } from "@/server/find/store-search";

export const dynamic = "force-dynamic";
export const metadata = { title: "Store search · Admin" };

/** Cost meter and daily limit for the store results on /find. */
export default async function StoreSearchPage() {
  await pageStaff("/admin/store-search");
  const r = await usageReport(db);
  const stat = (label: string, value: string) => (
    <div className="rounded-lg bg-surface p-4 shadow-sm"><p className="text-sm text-text-muted">{label}</p><p className="text-2xl font-bold text-text">{value}</p></div>
  );
  return (
    <Page title="Store search" intro="A new search (kept 24 hours) or a new product page (kept 30 days) costs 5 ScraperAPI credits; repeats are free. AI runs only once per product page, never for searching.">
      <div className="grid gap-3 sm:grid-cols-3">
        {stat("Credits used today", `${r.today.credits} / ${r.settings.dailyCredits}`)}
        {stat("Paid fetches today", String(r.today.fetches))}
        {stat("Free (cached) today", String(r.today.cacheHits))}
      </div>
      <StoreSearchSettings initial={r.settings} />
      <Table head={["Day (UTC)", "Credits", "Paid fetches", "Free (cached)"]}>
        {r.days.map((d) => (
          <tr key={d.day}><td className={td}>{d.day}</td><td className={td}>{d.credits}</td><td className={td}>{d.fetches}</td><td className={td}>{d.cacheHits}</td></tr>
        ))}
      </Table>
    </Page>
  );
}
