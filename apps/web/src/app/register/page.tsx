import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { getT } from "@/i18n/server";
import { safeCallbackUrl } from "@/lib/callback-url";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { RegisterForm } from "@/components/AuthForm";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { googleSignInEnabled } from "@/server/google-auth";
import { turnstileSiteKey } from "@/server/turnstile";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("register.title")} · ${t("app.name")}` };
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[] }> }) {
  const t = await getT();
  const callbackUrl = safeCallbackUrl((await searchParams).callbackUrl);
  if ((await auth())?.user?.id) redirect(callbackUrl);
  const loginHref = callbackUrl === "/" ? "/login" : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <main className="bg-surface">
      <AuthSplitLayout
        imageSrc="/images/auth-register.jpg"
        imageAlt={t("pages.register.imageAlt")}
        accentLine="Review Platform,"
        headlineLines={[t("pages.auth.socialNetwork"), t("pages.register.headline2")]}
        subline={t("pages.register.subline")}
      >
        <div>
          <h1 className="text-[2rem] font-bold leading-tight text-text">{t("register.title")}</h1>
          <p className="mt-2 text-sm text-text-muted">
            {t("register.haveAccount")}{" "}
            <Link className="font-semibold text-link hover:underline" href={loginHref}>
              {t("register.signIn")}
            </Link>
          </p>
          {googleSignInEnabled() && <GoogleSignInButton callbackUrl={callbackUrl} />}
          <RegisterForm callbackUrl={callbackUrl} hideFooterLink captchaSiteKey={turnstileSiteKey()} />
        </div>
      </AuthSplitLayout>
    </main>
  );
}
