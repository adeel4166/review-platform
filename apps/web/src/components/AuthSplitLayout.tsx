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
    <section className="grid min-h-dvh w-full gap-0 bg-bg lg:grid-cols-2 lg:p-3">
      {/* Left visual panel */}
      <div className="relative hidden min-h-[600px] overflow-hidden rounded-[30px] bg-bg-inverse lg:flex lg:flex-col lg:justify-between">
        <img src={imageSrc} alt={imageAlt} className="absolute inset-0 h-full w-full object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 bg-[rgb(10_14_24/0.3)]" />

        <div className="relative z-10 p-10">
          <Link href="/" aria-label={t("brand.home", { name: t("app.name") })} className="inline-flex">
            <BrandWordmark inverted />
          </Link>
        </div>

        <div className="relative z-10 p-5">
          <div className="liquid liquid-dark rounded-[30px] p-6 xl:p-7">
            <p className="text-[clamp(1.6rem,2.6vw,2.2rem)] font-bold leading-[1.15] text-white">
              <span className="font-extrabold text-[#8fb6ff]">{accentLine}</span>
              <span className="block">{headlineLines[0]}</span>
              <span className="block">{headlineLines[1]}</span>
            </p>
            {subline && <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-white/80">{subline}</p>}
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex flex-col justify-center bg-bg px-5 py-10 sm:px-10 lg:px-12 lg:py-16">
        <div className="relative mb-8 h-40 overflow-hidden rounded-[26px] bg-bg-inverse lg:hidden">
          <img src={imageSrc} alt={imageAlt} className="h-full w-full object-cover object-center" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-bg-inverse/85 via-bg-inverse/30 to-transparent" />
          <Link href="/" aria-label={t("brand.home", { name: t("app.name") })} className="absolute start-4 top-4 inline-flex">
            <BrandWordmark inverted className="!text-[1.1rem]" />
          </Link>
          <p className="absolute inset-x-0 bottom-0 p-4 text-lg font-bold leading-tight text-white">
            <span className="text-[#8fb6ff]">{accentLine}</span> {headlineLines[0]}
          </p>
        </div>

        <div className="mx-auto w-full max-w-[460px]">{children}</div>
      </div>
    </section>
  );
}
