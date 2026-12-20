import { ExternalLink } from "lucide-react";

/** Phone only: the buy link stays within thumb reach, floating above the tab bar while the page scrolls. */
export function BuyBar({ href, label, title }: { href: string; label: string; title: string }) {
  return (
    <div className="liquid fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-full py-2 pe-2 ps-5 md:hidden">
      <p className="min-w-0 flex-1 truncate text-sm font-bold text-text">{title}</p>
      <a href={href} target="_blank" rel="sponsored nofollow noopener noreferrer" className="apx-btn min-h-11 shrink-0 gap-2 px-5 text-sm">
        {label}
        <ExternalLink aria-hidden="true" className="h-4 w-4" />
      </a>
    </div>
  );
}
