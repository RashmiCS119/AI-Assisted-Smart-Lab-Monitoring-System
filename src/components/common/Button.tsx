import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 label-code font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-secondary",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-secondary hover:text-secondary-foreground",
        secondary:
          "bg-surface-low text-foreground border border-outline-strong hover:border-secondary",
        ghost:
          "bg-transparent text-muted-foreground hover:bg-surface-high hover:text-foreground",
        danger:
          "bg-transparent text-danger-strong border border-danger-strong hover:bg-danger-strong hover:text-danger-foreground",
        alert: "bg-danger-strong text-danger-foreground hover:opacity-90",
        link: "bg-secondary text-secondary-foreground hover:opacity-90",
      },
      size: {
        sm: "px-2 py-1 text-[10px]",
        md: "px-3 py-2",
        lg: "w-full px-4 py-3 text-[12px]",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
