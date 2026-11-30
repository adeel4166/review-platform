"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "./AppSidebar";
import { AppTopBar } from "./AppTopBar";
import { ThemeSwitch } from "./ThemeSwitch";
import { isChromeless } from "./nav";

/**
 * ApexFans application frame: sticky left sidebar (md rail / lg full) + content column with sticky page header.
 * Auth screens render full-bleed, like the template's split login/register pages.
 * `banner`, `footer` and `bottomNav` are server-rendered slots passed in from the root layout.
 */
export function AppShell({ children, banner, footer, bottomNav }: { children: ReactNode; banner?: ReactNode; footer?: ReactNode; bottomNav?: ReactNode }) {
  const pathname = usePathname() || "/";
  if (isChromeless(pathname)) {
    return (
      <>
        <div id="main" tabIndex={-1} className="min-h-dvh outline-hidden">{children}</div>
        <ThemeSwitch />
      </>
    );
  }
  return (
    <div className="flex min-h-dvh">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopBar />
        {banner}
        <div id="main" tabIndex={-1} className="min-h-[60vh] flex-1 pb-24 outline-hidden md:pb-0">{children}</div>
        {footer}
      </div>
      {bottomNav}
      <ThemeSwitch />
    </div>
  );
}
