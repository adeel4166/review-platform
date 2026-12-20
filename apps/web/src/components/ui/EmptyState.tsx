import type { ReactNode } from "react";
import { ImageOff, CircleCheck } from "lucide-react";

/** Decorative single-hue line illustration; meaning is carried by the heading. */
function Glyph({ done }: { done?: boolean }) {
  return (
    <span aria-hidden="true" className={`grid h-[88px] w-[88px] place-items-center rounded-full bg-bg ${done ? "text-success" : "text-text-muted"}`}>
      {done ? <CircleCheck size={40} strokeWidth={1.6} /> : <ImageOff size={36} strokeWidth={1.5} />}
    </span>
  );
}

export function EmptyState({ title, description, action, level = 2, done }: { title: string; description?: string; action?: ReactNode; level?: 2 | 3; done?: boolean }) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col items-center rounded-[26px] bg-surface px-6 py-12 text-center shadow-sm" data-testid="empty-state">
      <Glyph done={done} />
      <H className="mt-4 text-lg font-bold text-text">{title}</H>
      {description && <p className="mt-1.5 max-w-reading text-[0.925rem] leading-relaxed text-text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
