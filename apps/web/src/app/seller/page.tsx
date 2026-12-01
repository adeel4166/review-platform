import { db } from "@/server/db";
import { pageSeller } from "@/server/page-auth";
import { listMySellers } from "@/server/seller-views";
import { SellerPicker } from "@/components/seller/SellerCards";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("seller.list.title")} · ${t("app.name")}` };
}

export default async function MySellersPage() {
  const t = await getT();
  const u = await pageSeller("/seller");
  const sellers = await listMySellers(db, { id: u.id, role: u.role });
  return (
    <main className="mx-auto max-w-content px-4 py-8">
      <h1 className="text-2xl font-semibold">{t("seller.list.title")}</h1>
      <SellerPicker sellers={sellers.map((x) => ({ id: x.id, name: x.name, role: x.role, status: x.status }))} />
    </main>
  );
}
