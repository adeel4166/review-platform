import type { ReactNode } from "react";
import type { Metadata } from "next";
import { siteUrl } from "@/server/seo";
import { cookies, headers } from "next/headers";
import { SoftWall } from "@/components/auth/SoftWall";
import { Karla } from "next/font/google";
import { dirFor, getLocale, getT } from "@/i18n/server";
import { LocaleProvider } from "@/i18n/client";
import { MESSAGES } from "@/i18n/messages";
import { EmailVerificationBanner } from "@/components/seller/EmailVerificationBanner";
import { SiteBanner } from "@/components/SiteBanner";
import { SiteFooter } from "@/components/SiteFooter";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { AppShell } from "@/components/shell/AppShell";
import { NavCommitWatchdog } from "@/components/shell/NavCommitWatchdog";
import { LiquidGlass } from "@/components/shell/LiquidGlass";
import { ToastProvider } from "@/components/ui/Toast";
import { Providers } from "@/components/Providers";
import { auth } from "@/server/auth";
import { SessionSeed, type SessionState } from "@/lib/use-session-user";
import "./globals.css";

// ApexFans type: Karla (variable 200–800). Only the latin face is preloaded; latin-ext is swap-only (ADR-0034 D10 font budget).
const karla = Karla({ subsets: ["latin"], display: "swap", variable: "--font-karla", adjustFontFallback: true });
const karlaExt = Karla({ subsets: ["latin-ext"], display: "swap", preload: false, variable: "--font-karla-ext", adjustFontFallback: false });

const origin = siteUrl();
export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return {
    title: t("app.name"),
    description: `${t("home.tagline")} ${t("home.sub")}`,
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    openGraph: { siteName: t("app.name"), type: "website", locale, title: t("app.name"), description: `${t("home.tagline")} ${t("home.sub")}` },
    twitter: { card: "summary_large_image" },
  };
}
export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf0f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1020" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Cheap signed-in hint for the soft wall (a session cookie exists); real checks stay on the server.
  const jar = await cookies();
  const signedIn = jar.getAll().some((c) => /^(__Secure-)?authjs\.session-token(\.\d+)?$/.test(c.name));
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  // Same shape the client hook builds from /api/auth/session; `null` (lookup failed) lets the client fetch it instead.
  let seed: SessionState | null = null;
  if (signedIn) {
    try {
      const u = (await auth())?.user;
      seed = u?.id ? { kind: "in", user: { id: u.id, name: u.name ?? u.email ?? "Me", handle: u.handle ?? null, image: u.image ?? null, role: u.role ?? "user" } } : { kind: "out" };
    } catch { seed = null; }
  } else seed = { kind: "out" };
  return (
    <html lang={locale} dir={dirFor(locale)} className={`${karla.variable} ${karlaExt.variable}`} suppressHydrationWarning>
      <body className="bg-bg text-text antialiased">
        <LocaleProvider locale={locale} messages={MESSAGES[locale]}>
        <Providers nonce={nonce}>
        <SessionSeed value={seed}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-3">
          {t("nav.skip")}
        </a>
        <ToastProvider>
          <AppShell banner={<><SiteBanner /><EmailVerificationBanner /></>} footer={<SiteFooter />} bottomNav={<MobileBottomNav />}>
            {children}
            <SoftWall signedIn={signedIn} />
            <LiquidGlass />
            <NavCommitWatchdog />
          </AppShell>
        </ToastProvider>
        </SessionSeed>
        </Providers>
        </LocaleProvider>
      </body>
    </html>
  );
}
