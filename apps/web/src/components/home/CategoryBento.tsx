import Link from "next/link";
import { ArrowRight, BookOpen, Camera, Dumbbell, Headphones, Home, Laptop, Layers, Sparkles, Watch } from "lucide-react";
import { db } from "@/server/db";
import { listCategoryCounts } from "@/server/home-stats";
import { t } from "@/i18n/en";
import { EmptyState } from "../ui/EmptyState";
import { Reveal } from "../ui/Reveal";

function categoryIcon(slug: string) {
  const s = slug.toLowerCase();
  if (s.includes("audio") || s.includes("headphone") || s.includes("electron")) return Headphones;
  if (s.includes("home") || s.includes("kitchen")) return Home;
  if (s.includes("book")) return BookOpen;
  if (s.includes("laptop") || s.includes("comput") || s.includes("tech")) return Laptop;
  if (s.includes("camera") || s.includes("photo")) return Camera;
  if (s.includes("watch") || s.includes("wear")) return Watch;
  if (s.includes("fit") || s.includes("sport") || s.includes("outdoor")) return Dumbbell;
  if (s.includes("beauty") || s.includes("care")) return Sparkles;
  return Layers;
}

export async function CategoryBento() {
  const cats = await listCategoryCounts(db, 7);
  return (
    <section aria-labelledby="home-cats" className="mx-auto max-w-content px-4 py-12 md:px-6 lg:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Explore</p>
          <h2 id="home-cats" className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">{t("home.categories.title")}</h2>
        </div>
        <Link href="/products" className="inline-flex min-h-target items-center gap-1 text-sm font-semibold text-link hover:underline">
          {t("home.categories.all")}
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
      {cats.length === 0 ? <div className="mt-4"><EmptyState title={t("home.categories.empty")} /></div> : (
        <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
          {cats.map((c, i) => {
            const featured = i === 0;
            const Icon = categoryIcon(c.slug);
            return (
              <Reveal as="li" key={c.id} delay={i * 0.04}
                className={`group relative flex min-h-32 flex-col justify-between rounded-2xl p-5 transition-all hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${featured ? "col-span-2 bg-gradient-brand text-on-brand shadow-md hover:shadow-glow md:row-span-2 lg:col-span-2" : "border border-border bg-surface shadow-sm hover:border-border-strong hover:shadow-md lg:col-span-2"}`}>
                <div className="flex items-start justify-between">
                  <span aria-hidden="true" className={`inline-flex items-center justify-center rounded-xl ${featured ? "h-12 w-12 bg-white/20" : "h-10 w-10 bg-primary-subtle text-on-primary-subtle"}`}>
                    <Icon className={featured ? "h-6 w-6" : "h-5 w-5"} />
                  </span>
                  <ArrowRight aria-hidden="true" className={`h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none ${featured ? "text-on-brand/80" : "text-text-muted"}`} />
                </div>
                <div className="mt-4">
                  <h3 className={`font-semibold tracking-tight ${featured ? "text-2xl" : "text-lg"}`}>
                    <Link href={`/products?category=${encodeURIComponent(c.slug)}`} aria-label={t("home.categories.tile", { category: c.name, count: c.count })} className="after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-offset-4">{c.name}</Link>
                  </h3>
                  <p className={`mt-0.5 text-sm ${featured ? "text-on-brand/90" : "text-text-muted"}`}><bdi>{t("home.categories.count", { count: c.count })}</bdi></p>
                </div>
              </Reveal>
            );
          })}
          <li className="group relative flex min-h-32 items-center justify-between gap-2 rounded-2xl border border-dashed border-border-strong bg-bg-subtle p-5 transition-colors hover:bg-surface lg:col-span-1">
            <Link href="/products" className="font-semibold text-text after:absolute after:inset-0 after:content-['']">{t("home.categories.all")}</Link>
            <ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 motion-reduce:transition-none" />
          </li>
        </ul>
      )}
    </section>
  );
}

export function CategoryBentoFallback() {
  return <div aria-hidden="true" className="mx-auto min-h-72 max-w-content px-4 py-10 md:px-6 lg:px-8" />;
}
