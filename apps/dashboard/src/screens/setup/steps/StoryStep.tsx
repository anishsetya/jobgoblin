// Step 5: Your story. What Claude found in the resume, on one page that reads like the resume. "Looks right, continue"
// confirms exactly the items on the page and goes on; until then nothing is confirmed, because only what the person
// said is right may be used in a resume or a fit score. Spec: PRD P2, and
// docs/superpowers/specs/2026-12-24-one-page-story-check-design.md.
import { useTranslation } from "react-i18next";
import { ErrorNotice } from "@/components/ErrorNotice";
import { LoadingNote } from "@/components/LoadingNote";
import { StoryPage } from "@/components/StoryPage";
import { useStoryConfirmation } from "@/components/useStoryConfirmation";
import { SetupFrame } from "../SetupFrame";
import { SETUP_STEP, useSetupNavigation } from "../setupSteps";

export function StoryStep() {
  const { t } = useTranslation();
  const { goNext } = useSetupNavigation(SETUP_STEP.story);
  const { story, waitingCount, canConfirm, hint, confirm, isConfirming, error, setIsEditing } = useStoryConfirmation();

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
      canContinue={canConfirm}
      continueHint={hint}
      continueLabel={waitingCount > 0 ? t("story:looksRightContinue") : undefined}
      onContinue={() => void confirm(goNext)}
      isWorking={isConfirming}
    >
      {renderStory()}
      <ErrorNotice error={error} />
    </SetupFrame>
  );
}
