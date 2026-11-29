/** Bespoke geometric brand mark (minimalist precision aperture + check). Pure SVG, zero runtime JS. */
export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path
        d="M10.25 16.5L14.25 20.5L22.25 11.75"
        stroke="var(--color-surface)"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
