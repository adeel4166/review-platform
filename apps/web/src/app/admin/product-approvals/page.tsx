import { ProductApprovalsQueue } from "@/components/admin/ProductApprovalsQueue";
import { pageStaff } from "@/server/page-auth";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("staff.nav.productApprovals")} · ${t("app.name")}` };

/** Admin-only (ADMIN, SUPER_ADMIN): seller listings waiting for approval. The APIs enforce requireAdmin (+2FA) independently. */
export default async function AdminProductApprovalsPage() {
  await pageStaff("/admin/product-approvals");
  return <main><ProductApprovalsQueue /></main>;
}
