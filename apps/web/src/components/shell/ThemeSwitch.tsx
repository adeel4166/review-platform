"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { useT } from "@/i18n/client";

const OPTIONS = [
  { value: "light", label: "theme.light", icon: Sun },
  { value: "dark", label: "theme.dark", icon: Moon },
  { value: "system", label: "theme.system", icon: Monitor },
] as const;

/**
 * Appearance control that lives inside navigation (sidebar footer, mobile menu) instead of floating over content.
 * - "segmented": Light / Dark / System pill row with labels (lg sidebar, mobile menu sheet).
 * - "icon": single round button that flips light <-> dark (md icon rail).
 */
export function ThemeSwitch({ variant = "segmented", className = "" }: { variant?: "segmented" | "icon"; className?: string }) {
  const t = useT();
  const { theme = "system", resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? theme : "system";
  const dark = mounted && resolvedTheme === "dark";

  if (variant === "icon") {
    const Icon = dark ? Sun : Moon;
    const next = dark ? t("theme.light") : t("theme.dark");
    return (
      <button
        type="button"
        onClick={() => setTheme(dark ? "light" : "dark")}
        aria-label={`${t("theme.label")}: ${next}`}
        title={next}
        className={`inline-flex h-11 w-11 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-surface hover:text-link motion-reduce:transition-none ${className}`}
      >
        <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.7} />
      </button>
    );
  }

  return (
    <div role="radiogroup" aria-label={t("theme.label")} className={`grid grid-cols-3 gap-1 rounded-full bg-bg-subtle p-1 ${className}`}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const on = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setTheme(value)}
            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors duration-base motion-reduce:transition-none ${
              on ? "bg-surface text-link shadow-xs" : "text-text-muted hover:text-text"
            }`}
          >
            <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span>{t(label)}</span>
          </button>
        );
      })}
    </div>
  );
}
