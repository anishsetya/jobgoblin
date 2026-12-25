// Five short, optional questions about one job or project (#54). The answers become waiting lines in Your story once the
// person asks for suggestions; nothing the person did not say can be added, and they confirm every line.
// The dialog around it holds the text, so it can save what was typed when it closes.
import type { StoryInterviewAnswers, StoryItem } from "@jobgoblin/schemas";
import { STORY_INTERVIEW_QUESTIONS } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { nameWithOrganization } from "@/lib/storyGroups";
import { Field } from "./ui/Field";
import { Textarea } from "./ui/Textarea";

type StoryInterviewFormProps = {
  item: StoryItem; // the experience or project asked about
  answers: StoryInterviewAnswers;
  onChange: (answers: StoryInterviewAnswers) => void;
};

export function StoryInterviewForm({ item, answers, onChange }: StoryInterviewFormProps) {
  const { t } = useTranslation();
  return (
    <section className="grid gap-3" aria-label={t("common:interview.formLabel", { name: nameWithOrganization(item) })}>
      {STORY_INTERVIEW_QUESTIONS.map((question) => (
        <Field key={question} label={t(`common:interview.questions.${question}.label`)} hint={t(`common:interview.questions.${question}.hint`)}>
          {(control) => (
            <Textarea
              {...control}
              rows={question === "built" ? 4 : 2}
              value={answers[question]}
              onChange={(event) => onChange({ ...answers, [question]: event.target.value })}
            />
          )}
        </Field>
      ))}
    </section>
  );
}
