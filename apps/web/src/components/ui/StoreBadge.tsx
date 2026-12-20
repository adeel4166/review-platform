/** Which store a product comes from, readable before it is opened. Colours are fixed per store (not theme tokens) and pass contrast. */
const STYLE: Record<string, string> = {
  Amazon: "bg-[#232f3e] text-white",
  eBay: "bg-[#0654ba] text-white",
  Walmart: "bg-[#0071dc] text-white",
};

export function StoreBadge({ store, className = "" }: { store: string; className?: string }) {
  return <span data-testid="store-badge" className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold shadow-xs ${STYLE[store] ?? "bg-surface text-text"} ${className}`}>{store}</span>;
}
