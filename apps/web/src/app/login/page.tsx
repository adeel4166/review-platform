import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { getT } from "@/i18n/server";
import { safeCallbackUrl } from "@/lib/callback-url";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { LoginForm } from "@/components/AuthForm";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { googleSignInEnabled } from "@/server/google-auth";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t("login.title")} · ${t("app.name")}` };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[] }> }) {
  const t = await getT();
  const callbackUrl = safeCallbackUrl((await searchParams).callbackUrl);
  if ((await auth())?.user?.id) redirect(callbackUrl);
  const registerHref = callbackUrl === "/" ? "/register" : `/register?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <main className="bg-surface">
      <AuthSplitLayout
        imageSrc="/images/auth-login.jpg"
        imageAlt={t("pages.login.imageAlt")}
        accentLine="Review Platform,"
        headlineLines={[t("pages.auth.socialNetwork"), t("pages.login.headline2")]}
        subline={t("pages.login.subline")}
      >
        <div>
          <h1 className="text-[2rem] font-bold leading-tight text-text">{t("login.title")}</h1>
          <p className="mt-2 text-sm text-text-muted">
            {t("login.newHere")}{" "}
            <Link className="font-semibold text-link hover:underline" href={registerHref}>
              {t("login.createAccount")}
            </Link>
          </p>
          {googleSignInEnabled() && <GoogleSignInButton callbackUrl={callbackUrl} />}
          <LoginForm callbackUrl={callbackUrl} hideFooterLink />
        </div>
      </AuthSplitLayout>
    </main>
  );
}
