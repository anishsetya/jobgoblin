// A tick box with its label beside it. The label is part of the control, so clicking the words works too.
import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

type CheckboxProps = Omit<ComponentProps<"input">, "type" | "id"> & {
  label: string;
  hint?: string;
};

export function Checkbox({ label, hint, className, ...props }: CheckboxProps) {
  const id = useId();
  const hintId = `${id}-hint`;

  return (
    <div className={cn("flex items-start gap-3", className)}>
      <input
        id={id}
        type="checkbox"
        aria-describedby={hint === undefined ? undefined : hintId}
        className="mt-3 size-5 shrink-0 accent-accent"
        {...props}
      />
      <div>
        {/* The padding makes the words a target 44 pixels high. */}
        <label htmlFor={id} className="block py-2.5">
          {label}
        </label>
        {hint !== undefined && (
          <p id={hintId} className="-mt-2 pb-1 text-sm text-muted">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
