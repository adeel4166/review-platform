import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex min-h-target shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-[0.9rem] font-semibold transition-[background-color,color,box-shadow,transform] duration-base ease-standard active:scale-[0.98] outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary px-5 font-semibold text-on-primary hover:bg-primary-hover hover:shadow-glow",
        soft: "bg-primary-subtle px-5 text-on-primary-subtle hover:bg-primary-hover hover:text-on-primary",
        pill: "rounded-full bg-primary px-7 font-bold text-on-primary hover:bg-primary-hover hover:shadow-glow",
        secondary: "border border-border bg-surface px-5 text-text hover:border-primary hover:bg-primary-subtle hover:text-on-primary-subtle",
        ghost: "px-3 text-text-muted hover:bg-bg-subtle hover:text-text",
        danger: "bg-danger-bg px-5 font-semibold text-danger hover:bg-danger hover:text-white",
        link: "text-link underline underline-offset-2",
      },
      size: { md: "", sm: "min-h-9 px-4 text-sm", icon: "min-w-target rounded-full px-0" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
