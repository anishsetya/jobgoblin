// The boxes for one item of Your story. Which ones appear depends on the kind of item: a job has a title, company,
// place and dates; an achievement has its text, tools and numbers. Used by the edit form and by "Add something missing".
import type { StoryItemKind } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { FIELDS_OF_KIND, type StoryItemDraft, type StoryItemDraftErrors, type StoryItemDraftField } from "@/lib/storyItemDraft";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { Textarea } from "./ui/Textarea";

type StoryItemFieldsProps = {
  kind: StoryItemKind;
  draft: StoryItemDraft;
  errors: StoryItemDraftErrors;
  onChange: (field: StoryItemDraftField, value: string) => void;
};

const HINTS: Partial<Record<StoryItemDraftField, string>> = {
  startDate: "common:story.form.hint.startDate",
  endDate: "common:story.form.hint.endDate",
  tools: "common:story.form.hint.list",
  numbers: "common:story.form.hint.list",
};

export function StoryItemFields({ kind, draft, errors, onChange }: StoryItemFieldsProps) {
  const { t } = useTranslation();

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIELDS_OF_KIND[kind].map((field) => {
        const hint = HINTS[field];
        const isText = field === "text";
        return (
          <Field
            key={field}
            label={isText ? t(`common:story.textLabel.${kind}`) : t(`common:story.form.${field}`)}
            hint={hint === undefined ? undefined : t(hint)}
            error={errors[field]}
            className={isText ? "sm:col-span-2" : undefined}
          >
            {(control) =>
              isText ? (
                <Textarea {...control} rows={3} value={draft.text} onChange={(event) => onChange("text", event.target.value)} />
              ) : (
                <Input {...control} value={draft[field]} onChange={(event) => onChange(field, event.target.value)} />
              )
            }
          </Field>
        );
      })}
    </div>
  );
}
