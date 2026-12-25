// Step 5: Your story. What Claude found in the resume, on one page that reads like the resume. "Looks right, continue"
// confirms exactly the items on the page and goes on; until then nothing is confirmed, because only what the person
// said is right may be used in a resume or a fit score. Spec: PRD P2, and
// docs/superpowers/specs/2026-12-24-one-page-story-check-design.md.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useConfirmStoryItems, useStory, useStoryChecks } from "@/api/story";
import { useActiveStoryRun } from "@/api/storyInterview";
import { ErrorNotice } from "@/components/ErrorNotice";
import { LoadingNote } from "@/components/LoadingNote";
import { StoryPage } from "@/components/StoryPage";
import { SetupFrame } from "../SetupFrame";
import { SETUP_STEP, useSetupNavigation } from "../setupSteps";

export function StoryStep() {
  const { t } = useTranslation();
  const { goNext } = useSetupNavigation(SETUP_STEP.story);
  const story = useStory();
  const checks = useStoryChecks();
  const isWriting = useActiveStoryRun() !== null;
  const confirmItems = useConfirmStoryItems();
  const [isEditing, setIsEditing] = useState(false);

  const items = story.data ?? [];
  const waitingIds = items.filter((item) => item.status === "pending").map((item) => item.id);
  const hasItems = items.some((item) => item.status !== "rejected");
  const isLoaded = story.isSuccess && checks.isSuccess;

  function goOn(): void {
    if (waitingIds.length === 0) goNext();
    else confirmItems.mutate(waitingIds, { onSuccess: goNext });
  }

  // Why the button is off, in one short sentence.
  function continueHint(): string | undefined {
    if (!isLoaded) return undefined;
    if (isWriting) return t("story:hint.writing");
    if (isEditing) return t("story:hint.editing");
    return hasItems ? undefined : t("story:hint.empty");
  }

  function renderStory() {
    if (story.isPending) return <LoadingNote />;
    if (story.isError) return <ErrorNotice error={story.error} onRetry={() => void story.refetch()} />;
    return <StoryPage items={story.data} onEditingChange={setIsEditing} />;
  }

  return (
    <SetupFrame
      step={SETUP_STEP.story}
      title={t("story:title")}
      description={t("story:description")}
      canContinue={isLoaded && hasItems && !isWriting && !isEditing}
      continueHint={continueHint()}
      continueLabel={waitingIds.length > 0 ? t("story:looksRightContinue") : undefined}
      onContinue={goOn}
      isWorking={confirmItems.isPending}
    >
      {renderStory()}
      <ErrorNotice error={confirmItems.error} />
    </SetupFrame>
  );
}
