import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { t } from "@/i18n/en";
import { safeCallbackUrl } from "@/lib/callback-url";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { RegisterForm } from "@/components/AuthForm";

export const metadata = { title: `${t("register.title")} · ${t("app.name")}` };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[] }> }) {
  const callbackUrl = safeCallbackUrl((await searchParams).callbackUrl);
  if ((await auth())?.user?.id) redirect(callbackUrl);
  const loginHref = callbackUrl === "/" ? "/login" : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <main className="bg-surface">
      <AuthSplitLayout
        imageSrc="/images/auth-register.jpg"
        imageAlt="Join Review Platform"
        accentLine="Review Platform,"
        headlineLines={["Social Network,", "Content Creators"]}
        subline="Create your profile to post photos, upload reels, follow reviewers, and share trusted reviews."
      >
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">{t("register.title")}</h1>
          <p className="mt-1.5 text-sm text-text-muted">
            {t("register.haveAccount")}{" "}
            <Link className="font-semibold text-primary hover:underline" href={loginHref}>
              {t("register.signIn")}
            </Link>
          </p>
          <RegisterForm callbackUrl={callbackUrl} hideFooterLink />
        </div>
      </AuthSplitLayout>
    </main>
  );
}
