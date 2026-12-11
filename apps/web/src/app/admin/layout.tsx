import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";
import { db } from "@/server/db";
import { getQueueCounts } from "@/server/admin/dashboard";
import { pageStaff } from "@/server/page-auth";

export const dynamic = "force-dynamic";

/** QA: admin tabs all read "Review Platform". Pages that set their own title become "<title> · Admin"; the rest read "Admin". Staff pages stay out of search. */
export const metadata: Metadata = { title: { template: "%s · Admin", default: "Admin" }, robots: { index: false, follow: false } };

/** Staff shell (07): every /admin page and API is ADMIN/SUPER_ADMIN only, so the layout guard matches; APIs still enforce 2FA. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await pageStaff("/admin");
  // QA C4: waiting counts next to the queue links (a failed count never blocks the page).
  const badges = await getQueueCounts(db).catch(() => ({}));
  return <AdminShell badges={badges}>{children}</AdminShell>;
}
