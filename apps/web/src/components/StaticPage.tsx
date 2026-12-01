import type { ReactNode } from "react";

/** Shared shell for the plain-text information pages (trust, legal, help). */
export function StaticPage({ title, intro, updated, children }: { title: string; intro?: string; updated?: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-reading px-4 py-6 md:px-6 md:py-10">
      <article className="rounded-xl border border-border bg-surface p-6 md:p-8">
        <h1 className="text-2xl font-bold leading-tight text-text md:text-3xl">{title}</h1>
        {updated && <p className="mt-1 text-xs text-text-muted">Last updated {updated}</p>}
        {intro && <p className="mt-3 text-text-muted">{intro}</p>}
        <div className="mt-6 space-y-6 text-[0.95rem] leading-relaxed text-text [&_h2]:text-lg [&_h2]:font-bold [&_li]:mt-1.5 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:ps-5 [&_a]:font-semibold [&_a]:text-link [&_a:hover]:underline">
          {children}
        </div>
      </article>
    </main>
  );
}
