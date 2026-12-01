import { BusinessPlansAdmin } from "@/components/admin/BusinessPlansAdmin";
import { pageStaff } from "@/server/page-auth";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("staff.nav.businessPlans")} · ${t("app.name")}` };

/** Admin-only (ADMIN, SUPER_ADMIN): business plans and sponsored placement. The API enforces requireAdmin (+2FA) independently. */
export default async function AdminBusinessPlansPage() {
  await pageStaff("/admin/business-plans");
  return <main><BusinessPlansAdmin /></main>;
}
