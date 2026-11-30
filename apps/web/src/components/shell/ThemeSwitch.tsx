"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { t } from "@/i18n/en";

/**
 * ApexFans floating light/dark switch (bottom-right pill). Writes an explicit theme; the full
 * System / Light / Dark menu stays available in the command palette and ThemeToggle.
 */
export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  const btn = (active: boolean) =>
    `inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-base motion-reduce:transition-none ${
      active ? "bg-primary text-on-primary shadow-glow" : "text-text-muted hover:text-text"
    }`;

  return (
    <div
      role="group"
      aria-label={t("theme.label")}
      className="fixed bottom-20 end-4 z-40 flex items-center gap-1 rounded-full bg-surface p-1 shadow-lg ring-1 ring-border md:bottom-5 md:end-5"
    >
      <button type="button" aria-pressed={mounted ? !dark : undefined} aria-label={t("theme.light")} onClick={() => setTheme("light")} className={btn(mounted && !dark)}>
        <Sun aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>
      <button type="button" aria-pressed={mounted ? dark : undefined} aria-label={t("theme.dark")} onClick={() => setTheme("dark")} className={btn(dark)}>
        <Moon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>
    </div>
  );
}
