"use client";

import { useT } from "@/i18n/client";

/** Rounded-square purple app mark with a check (icon-only contexts: tablet rail, favicons, auth panel). Pure SVG. */
export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="10" fill="var(--color-primary)" />
      <path
        d="M10.25 16.5L14.25 20.5L22.25 11.75"
        stroke="#fff"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Two-tone wordmark in the ApexFans logo style: first word in coral, second word set in white on a purple pill.
 * Built from the app name, so it follows the i18n string.
 */
export function BrandWordmark({ className = "", inverted = false }: { className?: string; inverted?: boolean }) {
  const t = useT();
  const [first, ...rest] = t("app.name").split(" ");
  const second = rest.join(" ");
  return (
    // The brand is a Latin wordmark: keep its word order left-to-right on Urdu (RTL) pages too.
    <span dir="ltr" className={`inline-flex items-center gap-1 whitespace-nowrap text-[1.45rem] font-extrabold leading-none tracking-[-0.02em] ${className}`}>
      <span style={{ color: inverted ? "#fff" : "var(--apx-logo-coral)" }}>{first}</span>
      {/* The space keeps the accessible text "Review Platform" (not "ReviewPlatform"), so a link labelled "Review Platform home" passes WCAG 2.5.3. */}
      {second && " "}
      {second && <span className="rounded-[0.6rem] bg-primary px-2 pb-[0.2rem] pt-[0.15rem] text-on-primary">{second}</span>}
    </span>
  );
}
