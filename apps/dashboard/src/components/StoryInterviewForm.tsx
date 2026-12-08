// Five short, optional questions about one job or project (#54). The answers become pending lines in Your story
// once the person asks for suggestions; nothing the person did not say can be added, and they confirm every line.
import type { StoryInterview, StoryInterviewAnswers, StoryItem } from "@jobgoblin/schemas";
import { STORY_INTERVIEW_QUESTIONS } from "@jobgoblin/schemas";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSaveInterviewAnswers } from "@/api/storyInterview";
import { nameWithOrganization } from "@/lib/storyGroups";
import { ErrorNotice } from "./ErrorNotice";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";
import { Textarea } from "./ui/Textarea";

type StoryInterviewFormProps = {
  item: StoryItem; // the experience or project asked about
  interview: StoryInterview;
  headingLevel?: 3 | 4;
};

export function StoryInterviewForm({ item, interview, headingLevel = 3 }: StoryInterviewFormProps) {
  const { t } = useTranslation();
  const save = useSaveInterviewAnswers();
  const [draft, setDraft] = useState<StoryInterviewAnswers>(interview.answers);
  const [isSaved, setIsSaved] = useState(false);
  const Heading = headingLevel === 3 ? "h3" : "h4";
  const name = nameWithOrganization(item);

  function change(question: keyof StoryInterviewAnswers, value: string): void {
    setIsSaved(false);
    setDraft((current) => ({ ...current, [question]: value }));
  }

  function submit(): void {
    save.mutate({ itemId: item.id, answers: draft }, { onSuccess: () => setIsSaved(true) });
  }

  return (
    <section className="space-y-3" aria-label={t("common:interview.formLabel", { name })}>
      <Heading className="text-sm font-semibold wrap-anywhere">{name}</Heading>
      <div className="grid gap-3">
        {STORY_INTERVIEW_QUESTIONS.map((question) => (
          <Field key={question} label={t(`common:interview.questions.${question}.label`)} hint={t(`common:interview.questions.${question}.hint`)}>
            {(control) => (
              <Textarea {...control} rows={question === "built" ? 4 : 2} value={draft[question]} onChange={(event) => change(question, event.target.value)} />
            )}
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="small" disabled={save.isPending} onClick={submit}>
          {t("common:interview.save")}
        </Button>
        {isSaved && (
          <p role="status" className="text-sm text-success">
            {t("common:interview.saved")}
          </p>
        )}
      </div>
      <ErrorNotice error={save.error} />
    </section>
  );
}
