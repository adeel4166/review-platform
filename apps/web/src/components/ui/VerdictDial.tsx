/** Buyer score out of 10 in a ring. The colour follows the verdict lines: 7.5+ buy, under 5.5 skip. */
export function VerdictDial({ score, label, className = "h-11 w-11 text-[0.8rem]" }: { score: number; label?: string; className?: string }) {
  const tone = score >= 7.5 ? "var(--color-success)" : score >= 5.5 ? "var(--color-warning)" : "var(--color-danger)";
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
      className={`grid shrink-0 place-items-center rounded-full p-[4px] shadow-sm ${className}`}
      style={{ background: `conic-gradient(${tone} ${Math.min(100, Math.max(0, score * 10))}%, var(--color-border) 0)` }}
    >
      <span className="grid h-full w-full place-items-center rounded-full bg-surface font-bold tabular-nums text-text">{score.toFixed(1)}</span>
    </span>
  );
}
