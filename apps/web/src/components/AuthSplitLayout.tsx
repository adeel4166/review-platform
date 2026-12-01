import type { ReactNode } from "react";
import Link from "next/link";
import { BrandWordmark } from "./BrandMark";
import { getT } from "@/i18n/server";

/**
 * ApexFans split-screen authentication layout (login / register):
 * - Left 50% (lg+): full-bleed photo under a 60% charcoal veil, wordmark top-left, bold hero copy bottom-left
 *   with the accent line in brand purple.
 * - Right 50%: surface panel, form centred at max 460px.
 * - Below lg: compact photo banner above the form.
 */
export async function AuthSplitLayout({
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
  const t = await getT();
  return (
    <section className="grid min-h-dvh w-full overflow-hidden bg-bg lg:grid-cols-2">
      {/* Left visual panel */}
      <div className="relative hidden min-h-[600px] overflow-hidden bg-bg-inverse lg:flex lg:flex-col lg:justify-between">
        <img src={imageSrc} alt={imageAlt} className="absolute inset-0 h-full w-full object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 bg-[rgb(35_37_38/0.6)]" />

        <div className="relative z-10 p-10">
          <Link href="/" aria-label={t("brand.home", { name: t("app.name") })} className="inline-flex">
            <BrandWordmark inverted />
          </Link>
        </div>

        <div className="relative z-10 px-10 pb-14 xl:px-14">
          <p className="max-w-[90%] text-[clamp(1.8rem,3.2vw,2.8rem)] font-bold leading-[1.15] text-white">
            <span className="font-extrabold text-[#b68fff]">{accentLine}</span>
            <span className="block">{headlineLines[0]}</span>
            <span className="block">{headlineLines[1]}</span>
          </p>
          {subline && <p className="mt-4 max-w-md text-[0.95rem] leading-relaxed text-white/80">{subline}</p>}
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex flex-col justify-center bg-surface px-5 py-10 sm:px-10 lg:px-12 lg:py-16">
        <div className="relative mb-8 h-40 overflow-hidden rounded-lg bg-bg-inverse lg:hidden">
          <img src={imageSrc} alt={imageAlt} className="h-full w-full object-cover object-center" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-bg-inverse/85 via-bg-inverse/30 to-transparent" />
          <Link href="/" aria-label={t("brand.home", { name: t("app.name") })} className="absolute start-4 top-4 inline-flex">
            <BrandWordmark inverted className="!text-[1.1rem]" />
          </Link>
          <p className="absolute inset-x-0 bottom-0 p-4 text-lg font-bold leading-tight text-white">
            <span className="text-[#b68fff]">{accentLine}</span> {headlineLines[0]}
          </p>
        </div>

        <div className="mx-auto w-full max-w-[460px]">{children}</div>
      </div>
    </section>
  );
}
