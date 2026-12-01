import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { pageStaff } from "@/server/page-auth";

export const dynamic = "force-dynamic";

/** Staff shell (07): every /admin page and API is ADMIN/SUPER_ADMIN only, so the layout guard matches; APIs still enforce 2FA. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await pageStaff("/admin/moderation");
  return <AdminShell>{children}</AdminShell>;
}
