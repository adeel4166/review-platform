import { SocialModerationQueue } from "@/components/admin/SocialModerationQueue";
import { pageStaff } from "@/server/page-auth";
import { t } from "@/i18n/en";

export const dynamic = "force-dynamic";
export const metadata = { title: `${t("staff.nav.social")} · ${t("app.name")}` };

/** Admin-only: photo posts and reels waiting for approval, reported posts/comments, and illegal-content notices. APIs enforce requireAdmin (+2FA). */
export default async function AdminSocialModerationPage() {
  await pageStaff("/admin/social");
  return <main><SocialModerationQueue /></main>;
}
