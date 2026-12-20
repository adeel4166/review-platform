"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { MODE_HOME, useMode, type Mode } from "./mode";

/** Social | Shop switch for the top bar. Each side is a plain link to that side's home, so it works without scripts. */
export function ModeSwitch({ className = "" }: { className?: string }) {
  const t = useT();
  const mode = useMode();
  const tabs: { key: Mode; label: string }[] = [
    { key: "social", label: t("mode.social") },
    { key: "shop", label: t("mode.shop") },
  ];
  return (
    <nav aria-label={t("mode.label")} className={`liquid inline-flex rounded-full p-1 ${className}`}>
      {tabs.map(({ key, label }) => {
        const active = mode === key;
        return (
          <Link
            key={key}
            href={MODE_HOME[key]}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-8 items-center rounded-full px-2.5 text-[0.8rem] font-semibold transition-colors motion-reduce:transition-none min-[400px]:px-4 ${
              active ? "bg-[var(--liquid-on)] text-text shadow-sm" : "text-text-muted hover:text-text"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
