"use client";

import Link from "next/link";
import { MessagesSquare, ShoppingBag } from "lucide-react";
import { useT } from "@/i18n/client";
import { MODE_HOME, useMode, type Mode } from "./mode";

/** Social | Shop switch for the top bar. Each side is a plain link to that side's home, so it works without scripts. */
export function ModeSwitch({ className = "" }: { className?: string }) {
  const t = useT();
  const mode = useMode();
  const tabs: { key: Mode; label: string; Icon: typeof ShoppingBag }[] = [
    { key: "social", label: t("mode.social"), Icon: MessagesSquare },
    { key: "shop", label: t("mode.shop"), Icon: ShoppingBag },
  ];
  return (
    <nav aria-label={t("mode.label")} className={`inline-flex rounded-full bg-surface p-0.5 shadow-xs ${className}`}>
      {tabs.map(({ key, label, Icon }) => {
        const active = mode === key;
        return (
          <Link
            key={key}
            href={MODE_HOME[key]}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.8rem] font-semibold transition-colors motion-reduce:transition-none ${
              active ? "bg-primary text-on-primary shadow-glow" : "text-text-muted hover:text-link"
            }`}
          >
            <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
            <span className="sr-only min-[440px]:not-sr-only">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
