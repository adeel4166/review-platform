import { safeCallbackUrl } from "@/lib/callback-url";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { TwoFactorChallenge } from "@/components/account/TwoFactorChallenge";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("tf.challenge.title")} · ${t("app.name")}` };
}

/** Reachable only with a pending-2FA session (the middleware gate sends everything else here); a missing session just fails the POST. */
export default async function TwoFactorPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[] }> }) {
  const t = await getT();
  const callbackUrl = safeCallbackUrl((await searchParams).callbackUrl);
  return (
    <main className="bg-surface">
      <AuthSplitLayout
        imageSrc="/images/auth-login.jpg"
        imageAlt={t("pages.login.imageAlt")}
        accentLine="Review Platform,"
        headlineLines={[t("tf.page.h1"), t("tf.page.h2")]}
        subline={t("tf.page.sub")}
      >
        <TwoFactorChallenge callbackUrl={callbackUrl} />
      </AuthSplitLayout>
    </main>
  );
}
