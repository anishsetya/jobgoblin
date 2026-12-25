// Profile > Your story: "Tell us more about this" on a job or project opens its interview, with the answers saved
// before, and can turn them into suggested lines for that one job (#54).
import type { StoryInterview, StoryItem } from "@jobgoblin/schemas";
import { hasAnyAnswer } from "@jobgoblin/schemas";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useStoryInterviews } from "@/api/storyInterview";
import { nameWithOrganization } from "@/lib/storyGroups";
import { ErrorNotice } from "./ErrorNotice";
import { LoadingNote } from "./LoadingNote";
import { StoryInterviewForm } from "./StoryInterviewForm";
import { StorySuggestionsButton } from "./StorySuggestionsButton";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";

export function TellUsMoreDialog({ item }: { item: StoryItem }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const interviews = useStoryInterviews();
  const name = nameWithOrganization(item);
  const interview: StoryInterview = interviews.data?.interviews.find((candidate) => candidate.itemId === item.id) ?? {
    itemId: item.id,
    answers: { built: "", tools: "", scale: "", part: "", outcome: "" },
    updatedAt: null,
  };

  function renderBody() {
    if (interviews.isPending) return <LoadingNote />;
    if (interviews.isError) return <ErrorNotice error={interviews.error} onRetry={() => void interviews.refetch()} />;
    return (
      <div className="space-y-6">
        {/* The key resets the form when the saved answers arrive or change. */}
        <StoryInterviewForm key={interview.updatedAt ?? "new"} item={item} interview={interview} headingLevel={4} />
        <StorySuggestionsButton itemIds={hasAnyAnswer(interview.answers) ? [item.id] : []} label={t("common:interview.suggestOne")} />
      </div>
    );
  }

  return (
    <>
      <Button size="small" variant="tertiary" onClick={() => setOpen(true)} aria-label={t("common:interview.tellUsMoreLabel", { name })}>
        {t("common:interview.tellUsMore")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={t("common:interview.dialogTitle", { name })} description={t("common:interview.dialogDescription")}>
        {renderBody()}
      </Dialog>
    </>
  );
}
