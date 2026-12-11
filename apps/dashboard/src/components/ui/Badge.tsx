// A small label. Its tone says what it is about, so a color always means something: neutral is the default, amber
// is only for flags and risks, green only for success. Fit bands and application statuses have tones of their own;
// use them through BandBadge and StatusBadge, so the same band or status looks the same on every screen.
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-status-todo text-status-todo-text",
        amber: "bg-flag-soft text-flag",
        green: "bg-success-soft text-success",
        "band-great": "bg-band-great text-band-great-text",
        "band-stretch": "bg-band-stretch text-band-stretch-text",
        "band-long-shot": "bg-band-long-shot text-band-long-shot-text",
        "band-low": "bg-band-low text-band-low-text",
        "status-todo": "bg-status-todo text-status-todo-text",
        "status-waiting": "bg-status-waiting text-status-waiting-text",
        "status-sent": "bg-status-sent text-status-sent-text",
        "status-interviewing": "bg-status-interviewing text-status-interviewing-text",
        "status-closed": "bg-status-closed text-status-closed-text",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

type BadgeProps = ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
