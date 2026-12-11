// A group of radio buttons built from the browser's own inputs, wrapped in a <fieldset> with a
// <legend> so a screen reader announces the question before the options. Arrow keys move between options.
import { useId } from "react";

export type RadioOption = {
  value: string;
  label: string;
  hint?: string;
};

type RadioGroupProps = {
  legend: string;
  options: readonly RadioOption[];
  value: string;
  onChange: (value: string) => void;
};

export function RadioGroup({ legend, options, value, onChange }: RadioGroupProps) {
  const groupName = useId();

  return (
    <fieldset>
      <legend className="mb-1 text-sm font-bold">{legend}</legend>
      {options.map((option) => {
        const optionId = `${groupName}-${option.value}`;
        return (
          <div key={option.value} className="flex items-start gap-3">
            <input
              id={optionId}
              type="radio"
              name={groupName}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="mt-3 size-5 shrink-0 accent-accent"
            />
            <label htmlFor={optionId} className="block py-2.5">
              {option.label}
              {option.hint !== undefined && <span className="block text-sm text-muted">{option.hint}</span>}
            </label>
          </div>
        );
      })}
    </fieldset>
  );
}
