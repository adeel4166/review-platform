const sizes = { sm: "h-8 w-8 text-xs", md: "h-11 w-11 text-sm", lg: "h-16 w-16 text-xl" } as const;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const s = parts.length > 1 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : (parts[0] ?? "?").slice(0, 2);
  return s.toUpperCase();
}

/** User avatar: shows optimized Cloudinary photo when `src` is present, otherwise clean initials. Fixed size, zero layout shift. */
export function Avatar({
  name,
  src,
  size = "md",
  className = "",
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof sizes;
  className?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        loading="lazy"
        className={`inline-block shrink-0 rounded-full object-cover bg-bg-subtle ${sizes[size]} ${className}`}
      />
    );
  }
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary-subtle font-bold text-on-primary-subtle ${sizes[size]} ${className}`}>
      {initials(name)}
    </span>
  );
}
