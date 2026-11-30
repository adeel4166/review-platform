import * as React from "react";
import { cn } from "@/lib/cn";

export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "min-h-target w-full rounded-md border border-transparent bg-bg px-4 text-[0.9rem] text-text outline-hidden transition-shadow placeholder:text-text-muted focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
