import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Karla } from "next/font/google";
import { t } from "@/i18n/en";
import { EmailVerificationBanner } from "@/components/seller/EmailVerificationBanner";
import { SiteFooter } from "@/components/SiteFooter";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { AppShell } from "@/components/shell/AppShell";
import { ToastProvider } from "@/components/ui/Toast";
import { Providers } from "@/components/Providers";
import "./globals.css";

// ApexFans type: Karla (variable 200–800). Only the latin face is preloaded; latin-ext is swap-only (ADR-0034 D10 font budget).
const karla = Karla({ subsets: ["latin"], display: "swap", variable: "--font-karla", adjustFontFallback: true });
const karlaExt = Karla({ subsets: ["latin-ext"], display: "swap", preload: false, variable: "--font-karla-ext", adjustFontFallback: false });

export const metadata = { title: t("app.name") };
export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f0f2f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className={`${karla.variable} ${karlaExt.variable}`} suppressHydrationWarning>
      <body className="bg-bg text-text antialiased">
        <Providers nonce={nonce}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-3">
          {t("nav.skip")}
        </a>
        <ToastProvider>
          <AppShell banner={<EmailVerificationBanner />} footer={<SiteFooter />} bottomNav={<MobileBottomNav />}>
            {children}
          </AppShell>
        </ToastProvider>
        </Providers>
      </body>
    </html>
  );
}
