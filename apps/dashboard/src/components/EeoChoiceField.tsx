// One equal-opportunity question, answered with the choices US application forms offer (EEO_CHOICES), so the
// answer copies onto a form's dropdown as it is. An older answer that matches no choice stays selectable,
// marked as the person's own words, until they pick a choice.
import { useTranslation } from "react-i18next";
import { Field } from "./ui/Field";
import { Select } from "./ui/Select";

type EeoChoiceFieldProps = {
  label: string;
  choices: readonly string[];
  value: string;
  onChange: (value: string) => void;
};

export function EeoChoiceField({ label, choices, value, onChange }: EeoChoiceFieldProps) {
  const { t } = useTranslation();
  const isOwnWords = value.trim() !== "" && !choices.includes(value);

  return (
    <Field label={label}>
      {(control) => (
        <Select {...control} value={value} onChange={(event) => onChange(event.target.value)}>
          {isOwnWords && <option value={value}>{t("profile:answers.ownWords", { value })}</option>}
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
