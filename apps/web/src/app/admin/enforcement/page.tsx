import { EnforcementForm } from "@/components/appeals/EnforcementForm";
import { PenaltyList } from "@/components/admin/console/content";
import { Card, Tabs } from "@/components/admin/console/ui";
import { db } from "@/server/db";
import { listEnforcement } from "@/server/admin/detail";
import { pageStaff } from "@/server/page-auth";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("enf.h1")} · ${t("app.name")}` };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await pageStaff("/admin/enforcement");
  const tab = (await searchParams).tab === "history" ? "history" : "new";
  const items = await listEnforcement(db);
  return (
    <main className="space-y-5 px-4 py-6 md:px-6">
      <Tabs path="/admin/enforcement" current={tab} tabs={[["new", "Give a penalty"], ["history", "History", items.length]]} />
      {tab === "new"
        ? <EnforcementForm />
        : <Card title="Latest penalties"><PenaltyList items={items} /></Card>}
    </main>
  );
}
