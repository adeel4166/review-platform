"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, Check, Plus, Scale, X } from "lucide-react";
import type { MessageKey } from "@/i18n/en";
import { useT } from "@/i18n/client";
import { SORTS } from "./sorts";


/** Storefront "Sort by" select. Navigates on change (URL is the state, so it is shareable); a no-JS submit button keeps it usable. */
export function SortSelect({ value, hrefFor }: { value: string; hrefFor: Record<string, string> }) {
  const t = useT();
  const router = useRouter();
  return (
    <label className="relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-surface pe-3 ps-3.5 text-sm font-semibold text-text shadow-xs">
      <ArrowUpDown aria-hidden="true" className="h-4 w-4 text-text-muted" strokeWidth={1.8} />
      <span className="sr-only">{t("products.sortBy")}</span>
      <select
        name="sort"
        value={value}
        onChange={(e) => router.push(hrefFor[e.target.value] ?? "/products", { scroll: false })}
        className="cursor-pointer appearance-none bg-transparent pe-1 font-semibold outline-hidden"
      >
        {SORTS.map((s) => <option key={s.value} value={s.value}>{t(`products.sortBy.${s.value}` as MessageKey)}</option>)}
      </select>
    </label>
  );
}

/** Round "add to compare" toggle drawn over a product image. It is a real checkbox named `ids`, so the enclosing GET form still works without JS. */
export function CompareToggle({ id, name }: { id: string; name: string }) {
  const t = useT();
  return (
    <label className="group/cmp relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-surface/95 text-text shadow-sm backdrop-blur transition-colors hover:text-link has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus" title={t("compare.add")}>
      <input type="checkbox" name="ids" value={id} className="peer sr-only" />
      <Plus aria-hidden="true" className="h-[18px] w-[18px] peer-checked:hidden" strokeWidth={2.2} />
      <Check aria-hidden="true" className="hidden h-[18px] w-[18px] peer-checked:block" strokeWidth={2.6} />
      <span className="sr-only">{t("compare.add")}: {name}</span>
    </label>
  );
}

/**
 * Floating compare tray (storefront pattern): appears once a product is ticked, shows the count and submits the
 * surrounding form. Sits above the phone tab bar. Without JS the form's own submit button remains available.
 */
export function CompareTray() {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const sync = () => setCount(form.querySelectorAll('input[name="ids"]:checked').length);
    sync();
    form.addEventListener("change", sync);
    return () => form.removeEventListener("change", sync);
  }, []);

  function clear() {
    const form = ref.current?.closest("form");
    form?.querySelectorAll<HTMLInputElement>('input[name="ids"]:checked').forEach((i) => { i.checked = false; });
    setCount(0);
  }

  const ready = count >= 2 && count <= 4;
  return (
    <div ref={ref} aria-live="polite" className={`fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg transition-[opacity,transform] duration-base md:bottom-6 ${count > 0 ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}>
      <div className="flex items-center gap-3 rounded-full bg-text py-2 pe-2 ps-5 text-bg shadow-xl">
        <Scale aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={1.8} />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {t("compare.tray.selected", { count })} <span className="font-normal opacity-75">· {ready ? t("compare.tray.ready") : count > 4 ? t("compare.tray.max") : t("compare.tray.pick")}</span>
        </p>
        <button type="button" onClick={clear} aria-label={t("compare.tray.clear")} tabIndex={count > 0 ? 0 : -1} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full opacity-80 hover:bg-bg/15 hover:opacity-100">
          <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
        </button>
        <button type="submit" disabled={!ready} tabIndex={count > 0 ? 0 : -1} className="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-sm font-bold text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50">
          {t("compare.go")}
        </button>
      </div>
    </div>
  );
}
