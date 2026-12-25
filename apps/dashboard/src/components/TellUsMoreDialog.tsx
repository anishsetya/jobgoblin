// "Tell us more about this" on a job or project: opens its interview, with the answers given before, and can turn them
// into suggested lines for that one job (#54). Closing it saves what was typed, so nothing is lost; when saving fails it
// stays open and says why.
import type { StoryInterviewAnswers, StoryItem } from "@jobgoblin/schemas";
import { hasAnyAnswer } from "@jobgoblin/schemas";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSaveInterviewAnswers, useStoryInterviews } from "@/api/storyInterview";
import { nameWithOrganization } from "@/lib/storyGroups";
import { ErrorNotice } from "./ErrorNotice";
import { LoadingNote } from "./LoadingNote";
import { StoryInterviewForm } from "./StoryInterviewForm";
import { StorySuggestionsButton } from "./StorySuggestionsButton";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";

const NO_ANSWERS: StoryInterviewAnswers = { built: "", tools: "", scale: "", part: "", outcome: "" };

export function TellUsMoreDialog({ item }: { item: StoryItem }) {
  const { t } = useTranslation();
  const interviews = useStoryInterviews();
  const saveAnswers = useSaveInterviewAnswers();
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState<StoryInterviewAnswers | null>(null); // null until the person types something
  const [isSaved, setIsSaved] = useState(true);

  const name = nameWithOrganization(item);
  const savedAnswers = interviews.data?.interviews.find((interview) => interview.itemId === item.id)?.answers;
  const answers = typed ?? savedAnswers ?? NO_ANSWERS;

  function change(next: StoryInterviewAnswers): void {
    setTyped(next);
    setIsSaved(false);
  }

  // True when everything typed is saved.
  async function save(): Promise<boolean> {
    if (isSaved) return true;
    setIsSaved(true); // anything typed from here on counts as new again
    try {
      await saveAnswers.mutateAsync({ itemId: item.id, answers });
      return true;
    } catch {
      setIsSaved(false); // the notice below says what went wrong
      return false;
    }
  }

  async function close(): Promise<void> {
    if (await save()) setIsOpen(false);
  }

  function renderBody() {
    if (interviews.isPending) return <LoadingNote />;
    if (interviews.isError) return <ErrorNotice error={interviews.error} onRetry={() => void interviews.refetch()} />;
    return (
      <div className="space-y-6">
        <StoryInterviewForm item={item} answers={answers} onChange={change} />
        <ErrorNotice error={saveAnswers.error} />
        <StorySuggestionsButton itemId={item.id} label={t("common:interview.suggestOne")} hasAnswers={hasAnyAnswer(answers)} saveFirst={save} />
      </div>
    );
  }

  return (
    <>
      <Button size="small" variant="tertiary" onClick={() => setIsOpen(true)} aria-label={t("common:interview.tellUsMoreLabel", { name })}>
        {t("common:interview.tellUsMore")}
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => (open ? setIsOpen(true) : void close())}
        title={t("common:interview.dialogTitle", { name })}
        description={t("common:interview.dialogDescription")}
      >
        {renderBody()}
      </Dialog>
    </>
  );
}
