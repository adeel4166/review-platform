import Link from "next/link";
import { CircleUserRound, Bell, ChevronRight, Download, FileText, LayoutDashboard, Shield, Store, Trash2, User, UserX } from "lucide-react";
import { db } from "@/server/db";
import { getT } from "@/i18n/server";
import { getOwnProfile } from "@/server/social";
import { pageUser } from "@/server/page-auth";
import { ProfileEditor } from "@/components/profile/ProfileEditor";
import { TrustBand } from "@/components/TrustBand";
import { Avatar } from "@/components/ui/Avatar";
import { SignOutButton } from "@/components/SignOutButton";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("profile.edit.h1")} · ${t("app.name")}` };
}

const rowClass = "flex min-h-[3rem] items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium text-text transition-colors hover:bg-bg-subtle motion-reduce:transition-none";

export default async function OwnProfilePage() {
  const t = await getT();
  const u = await pageUser("/account/profile");
  const [p, isSeller] = await Promise.all([
    getOwnProfile(db, u.id),
    db.sellerMember.findFirst({ where: { userId: u.id }, select: { sellerId: true } }).then((r) => !!r).catch(() => false),
  ]);
  const isStaff = u.role === "admin" || u.role === "super_admin"; // the /admin console is admin-only

  return (
    <main className="mx-auto max-w-[920px] px-4 py-6 md:px-6 md:py-10">
      <div className="mb-6 flex items-center justify-between gap-3">
        <Link href={`/u/${p.handle}`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary-subtle px-4 text-sm font-semibold text-on-primary-subtle transition-colors hover:bg-primary hover:text-on-primary">
          <CircleUserRound aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
          <span>{t("pages.profile.viewPublic")}</span>
        </Link>
        <TrustBand band={p.band} />
      </div>

      <div className="grid gap-6 md:grid-cols-[260px_1fr] md:items-start">
        {/* Instagram-style Settings Menu */}
        <aside aria-label={t("pages.profile.settingsLabel")} className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
            <Avatar name={p.displayName} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-text">{p.displayName}</p>
              <p className="truncate text-xs text-text-muted">@{p.handle}</p>
            </div>
          </div>
          <nav className="divide-y divide-border">
            <Link href={`/u/${p.handle}`} className={rowClass}>
              <span className="flex items-center gap-3"><User aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />{t("profile.viewPublic")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
            </Link>
            <Link href="/account/notifications" className={rowClass}>
              <span className="flex items-center gap-3"><Bell aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />{t("notif.h1")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
            </Link>
            <Link href="/account/submissions" className={rowClass}>
              <span className="flex items-center gap-3"><FileText aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />{t("submissions.h1")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
            </Link>
            <Link href="/account/security/2fa/setup" className={rowClass}>
              <span className="flex items-center gap-3"><Shield aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />{t("pages.profile.security")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
            </Link>
            <Link href="/account/blocked" className={rowClass}>
              <span className="flex items-center gap-3"><UserX aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />{t("pages.blocked.title")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
            </Link>
            {/* Plain download link: the API returns the account's own data as JSON (limited to once a day). */}
            <a href="/api/account/export" download="my-review-platform-data.json" className={rowClass}>
              <span className="flex items-center gap-3"><Download aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />{t("pages.profile.download")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
            </a>
            {isStaff && (
              <Link href="/admin/moderation" className={rowClass}>
                <span className="flex items-center gap-3"><LayoutDashboard aria-hidden="true" className="h-4 w-4 text-link" strokeWidth={1.75} />{t("pages.profile.modConsole")}</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
              </Link>
            )}
            {isSeller ? (
              <Link href="/seller" className={rowClass}>
                <span className="flex items-center gap-3"><Store aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.75} />{t("pages.link.sellerHub")}</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
              </Link>
            ) : (
              <Link href="/sellers/new" className={rowClass}>
                <span className="flex items-center gap-3 text-text-muted"><Store aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />{t("pages.link.setUpBusiness")}</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-muted" />
              </Link>
            )}
            <SignOutButton variant="row" />
            <Link href="/account/delete" className="flex min-h-[3rem] items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium text-danger transition-colors hover:bg-danger-bg/50 motion-reduce:transition-none">
              <span className="flex items-center gap-3"><Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />{t("erase.open")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </nav>
        </aside>

        {/* Edit Profile Card */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <h1 className="text-xl font-bold tracking-tight text-text">{t("profile.edit.h1")}</h1>
          <ProfileEditor initial={p} />
        </section>
      </div>
    </main>
  );
}
