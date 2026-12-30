import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold tracking-[-0.01em] transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(43,63,150,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-brand-royal",
        accent:
          "bg-accent text-accent-foreground shadow-[0_1px_2px_rgba(21,128,61,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-emerald-700",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[0_1px_2px_rgba(190,18,60,0.25)] hover:bg-destructive/90",
        outline:
          "border border-border bg-white text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 hover:bg-slate-50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-slate-200/80",
        ghost: "hover:bg-secondary/90 text-foreground",
        link: "text-brand-sky underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-xs",
        lg: "h-10 rounded-lg px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  ),
);
Button.displayName = "Button";

export { Button, buttonVariants };
