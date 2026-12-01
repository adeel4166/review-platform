import { ProductImportAdmin } from "@/components/admin/ProductImportAdmin";
import { pageStaff } from "@/server/page-auth";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("staff.nav.productImport")} · ${t("app.name")}` };

/** Admin-only (ADMIN, SUPER_ADMIN): Amazon product import policy. The API enforces requireAdmin (+2FA) independently. */
export default async function AdminProductImportPage() {
  await pageStaff("/admin/product-import");
  return <main><ProductImportAdmin /></main>;
}
