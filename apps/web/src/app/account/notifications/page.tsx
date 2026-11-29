import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { db } from "@/server/db";
import { pageUser } from "@/server/page-auth";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("notif.h1")} · ${t("app.name")}` };

export default async function NotificationsPage() {
  const user = await pageUser("/account/notifications");
  const isStaff = user.role !== "user";
  const isSeller = isStaff
    ? false
    : !!(await db.sellerMember.findFirst({ where: { userId: user.id }, select: { sellerId: true } }).catch(() => null));

  return (
    <main className="mx-auto max-w-[640px] px-4 py-6 md:px-6 md:py-10">
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
        <span>Back to feed</span>
      </Link>
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <h1 className="text-xl font-bold tracking-tight text-text">{t("notif.h1")}</h1>
        <NotificationCenter isSellerOrStaff={isStaff || isSeller} />
      </div>
    </main>
  );
}
