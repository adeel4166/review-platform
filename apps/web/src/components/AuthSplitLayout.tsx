import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";
import { t } from "@/i18n/en";

/**
 * Full-height ApexFans-inspired split-screen authentication layout:
 * - Left 50% (desktop): full-bleed atmospheric editorial photography with bold brand typography at bottom-left.
 * - Right 50%: pure clean surface with centered auth form.
 * - Mobile (< lg): compact editorial header strip + clean form below.
 */
export function AuthSplitLayout({
  imageSrc,
  imageAlt,
  accentLine,
  headlineLines,
  subline,
  children,
}: {
  imageSrc: string;
  imageAlt: string;
  accentLine: string;
  headlineLines: [string, string];
  subline?: string;
  children: ReactNode;
}) {
  return (
    <section className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1440px] overflow-hidden bg-surface lg:grid-cols-2">
      {/* Left Visual Editorial Panel */}
      <div className="relative hidden min-h-[600px] overflow-hidden bg-black lg:flex lg:flex-col lg:justify-between">
        <img
          src={imageSrc}
          alt={imageAlt}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/20"
        />

        {/* Top-left subtle brand lockup */}
        <div className="relative z-10 flex items-center gap-2.5 p-8 text-on-primary">
          <BrandMark className="h-8 w-8 text-on-primary" />
          <span className="text-base font-semibold tracking-tight">{t("app.name")}</span>
        </div>

        {/* Bottom-left bold editorial typography (signature split-screen composition) */}
        <div className="relative z-10 p-10 xl:p-12">
          <p className="text-3xl font-bold leading-[1.12] tracking-tight text-on-primary xl:text-4xl">
            <span className="block text-primary-subtle">{accentLine}</span>
            <span className="block">{headlineLines[0]}</span>
            <span className="block">{headlineLines[1]}</span>
          </p>
          {subline && (
            <p className="mt-3 max-w-md text-sm leading-relaxed text-on-primary/80">
              {subline}
            </p>
          )}
        </div>
      </div>

      {/* Right Clean Form Panel */}
      <div className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14 xl:px-20">
        {/* Compact mobile editorial banner */}
        <div className="relative mb-6 h-36 overflow-hidden rounded-2xl bg-bg-inverse lg:hidden">
          <img src={imageSrc} alt={imageAlt} className="h-full w-full object-cover object-center" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-bg-inverse/85 via-bg-inverse/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 text-on-primary">
            <p className="text-lg font-bold leading-tight tracking-tight">
              <span className="text-primary-subtle">{accentLine}</span> {headlineLines[0]}
            </p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[400px]">{children}</div>
      </div>
    </section>
  );
}
