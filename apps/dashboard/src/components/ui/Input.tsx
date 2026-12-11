// A one-line text box. Always give it a label (use Field, or aria-label when the label is elsewhere).
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const controlClasses =
  "min-h-11.5 w-full rounded-control border-2 border-control bg-surface px-3.5 text-base text-text placeholder:text-muted " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger";

export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} className={cn(controlClasses, className)} {...props} />;
}
