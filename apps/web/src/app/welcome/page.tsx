import { db } from "@/server/db";
import { getT } from "@/i18n/server";
import { getOnboarding } from "@/server/onboarding";
import { pageUser } from "@/server/page-auth";
import { ProfileAvatarUploader, ProfileCoverBanner } from "@/components/profile/ProfileMediaControls";
import { WelcomeForm } from "@/components/auth/WelcomeForm";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("welcome.title")} · ${t("app.name")}`, robots: { index: false, follow: false } };
}

/** New-account setup (Instagram-style): cover, profile photo, name, username, bio. Every new sign-up lands here first. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const t = await getT();
  const u = await pageUser("/welcome");
  const o = await getOnboarding(db, u.id);
  const raw = (await searchParams).next ?? "/";
  const next = raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/welcome") ? raw : "/";
  return (
    <main className="mx-auto max-w-[560px] px-4 py-6 md:py-10">
      <h1 className="text-2xl font-bold tracking-tight text-text">{t("welcome.title")}</h1>
      <p className="mt-1 text-sm text-text-muted">{t("welcome.intro")}</p>
      <section aria-label={t("welcome.photos")} className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
        <ProfileCoverBanner initialUrl={o.coverUrl} isOwn />
        <div className="-mt-10 flex justify-center pb-3">
          <ProfileAvatarUploader name={o.displayName} initialUrl={o.avatarUrl} isOwn />
        </div>
        <p className="px-4 pb-4 text-center text-xs text-text-muted">{t("welcome.photos.help")}</p>
      </section>
      <WelcomeForm initial={{ displayName: o.displayName, handle: o.handle, bio: o.bio ?? "" }} done={o.profileComplete} next={next} />
    </main>
  );
}
