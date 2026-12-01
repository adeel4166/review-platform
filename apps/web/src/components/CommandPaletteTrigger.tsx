"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Search } from "lucide-react";
import { useT } from "@/i18n/client";

/** Palette code is only fetched on first open (button, Cmd/Ctrl+K); the header carries just this tiny trigger. */
const CommandPalette = dynamic(() => import("./CommandPalette"), { ssr: false });

export function CommandPaletteTrigger() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setLoaded(true);
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button type="button" aria-label={t("palette.open")} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" data-testid="palette-trigger"
        onClick={() => { setLoaded(true); setOpen(true); }}
        className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-3 text-text-muted shadow-xs transition-colors hover:bg-primary-subtle hover:text-link focus-visible:ring-2 focus-visible:ring-focus outline-hidden motion-reduce:transition-none">
        <Search size={19} strokeWidth={1.6} aria-hidden="true" className="lg:hidden" />
        <kbd aria-hidden="true" className="hidden whitespace-nowrap rounded-sm bg-bg px-1.5 py-0.5 font-sans text-[11px] font-bold text-text-muted lg:inline">Ctrl K</kbd>
      </button>
      {loaded && <CommandPalette open={open} onOpenChange={setOpen} />}
    </>
  );
}
