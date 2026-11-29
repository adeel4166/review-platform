import { StaffAppeals } from "@/components/appeals/StaffAppeals";
import { pageStaff } from "@/server/page-auth";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("sa.h1")} · ${t("app.name")}` };
export default async function AdminAppealsPage() {
  await pageStaff("/admin/appeals");
  return <main className="px-4 py-6 md:px-6"><StaffAppeals /></main>;
}
