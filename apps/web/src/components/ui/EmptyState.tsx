import type { ReactNode } from "react";
import { ImageOff } from "lucide-react";

/** Decorative single-hue line illustration; meaning is carried by the heading. */
function Glyph() {
  return (
    <span aria-hidden="true" className="apx-tile apx-tile-purple h-20 w-20 rounded-2xl">
      <ImageOff size={36} strokeWidth={1.5} />
    </span>
  );
}

export function EmptyState({ title, description, action, level = 2 }: { title: string; description?: string; action?: ReactNode; level?: 2 | 3 }) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col items-center rounded-lg bg-surface px-6 py-12 text-center shadow-sm" data-testid="empty-state">
      <Glyph />
      <H className="mt-4 text-lg font-bold text-text">{title}</H>
      {description && <p className="mt-1.5 max-w-reading text-[0.925rem] leading-relaxed text-text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
