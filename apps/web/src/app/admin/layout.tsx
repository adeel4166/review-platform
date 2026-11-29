import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { pageModerator } from "@/server/page-auth";

export const dynamic = "force-dynamic";

/** Staff shell (07): layout-level role guard ensures non-staff never see the admin rail; individual routes/APIs enforce finer tiers & 2FA. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await pageModerator("/admin/moderation");
  return <AdminShell>{children}</AdminShell>;
}
