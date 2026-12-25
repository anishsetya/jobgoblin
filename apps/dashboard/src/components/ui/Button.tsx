// The button: a pill at least 44 pixels high. Its looks, from loudest to quietest:
//   primary       the main action of a page or a dialog ("Find jobs", "Save")
//   go            the main action on a job ("Approve", "Open application")
//   secondary     the default, an outline
//   tertiary      underlined words, for small actions
//   quiet         no outline and no underline, for an icon or a choice among several
//   danger-quiet  removes or ends something
// `buttonVariants` also styles links that should look like buttons: <Button asChild><Link .../></Button>.
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold whitespace-nowrap " +
    "transition-colors disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-ink text-page hover:bg-soft",
        go: "bg-accent text-accent-contrast hover:bg-accent-hover",
        secondary: "border-2 border-ink text-ink hover:bg-surface-muted",
        tertiary: "text-ink underline underline-offset-4 hover:bg-surface-muted",
        quiet: "text-soft hover:bg-surface-muted hover:text-ink",
        "danger-quiet": "text-danger underline underline-offset-4 hover:bg-danger-soft",
      },
      size: {
        default: "min-h-11.5 px-5",
        small: "min-h-11 px-4",
      },
    },
    // Underlined words have no edge, so a wide margin around them would look like a mistake in the layout.
    compoundVariants: [{ variant: ["tertiary", "danger-quiet"], className: "min-w-11 px-1.5" }],
    defaultVariants: { variant: "secondary", size: "default" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    // Style the child (a link, say) as a button instead of rendering a <button>.
    asChild?: boolean;
  };

export function Button({ className, variant, size, asChild = false, type = "button", ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) return <Slot className={classes} {...props} />;
  // type="button" by default, so a button inside a form does not submit it by accident.
  return <button type={type} className={classes} {...props} />;
}
