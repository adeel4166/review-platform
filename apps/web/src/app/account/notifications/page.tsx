import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { db } from "@/server/db";
import { pageUser } from "@/server/page-auth";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("notif.h1")} · ${t("app.name")}` };
}

export default async function NotificationsPage() {
  const t = await getT();
  const user = await pageUser("/account/notifications");
  const isStaff = user.role !== "user";
  const isSeller = isStaff
    ? false
    : !!(await db.sellerMember.findFirst({ where: { userId: user.id }, select: { sellerId: true } }).catch(() => null));

  return (
    <main className="mx-auto max-w-[820px] px-4 py-6 md:px-6 md:py-8">
      <h1 className="text-[1.6rem] font-bold text-text max-md:sr-only">{t("notif.h1")}</h1>
      <NotificationCenter isSellerOrStaff={isStaff || isSeller} />
    </main>
  );
}
