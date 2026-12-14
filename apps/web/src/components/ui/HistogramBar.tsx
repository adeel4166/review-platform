/** Bar fills 0→value on load with plain CSS (no animation library on the product page). Fills from the inline-start; still for reduced-motion users. */
export function HistogramBar({ pct }: { pct: number }) {
  return (
    <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-bg-subtle">
      <span className="apx-bar-fill block h-full rounded-full bg-star" style={{ width: `${pct}%` }} />
    </span>
  );
}
