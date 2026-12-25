// Profile > Your story: the same page as setup step 5. Only confirmed items are ever used in a resume or a fit score
// (PRD P2), so while something waits, a notice says so and "Looks right" confirms what is on the page.
import { useTranslation } from "react-i18next";
import { ErrorNotice } from "@/components/ErrorNotice";
import { LoadingNote } from "@/components/LoadingNote";
import { StoryPage } from "@/components/StoryPage";
import { Button } from "@/components/ui/Button";
import { useStoryConfirmation } from "@/components/useStoryConfirmation";

const HINT_ID = "story-looks-right-hint";

export function StoryTab() {
  const { t } = useTranslation();
  const { story, waitingCount, canConfirm, hint, confirm, isConfirming, error, setIsEditing } = useStoryConfirmation();

  if (story.isPending) return <LoadingNote />;
  if (story.isError) return <ErrorNotice error={story.error} onRetry={() => void story.refetch()} />;

  return (
    <div className="space-y-6">
      <p className="max-w-reading text-muted">{t("profile:story.intro")}</p>
      {waitingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-notice border border-flag-line bg-flag-soft px-4 py-3 text-sm text-flag">
          <p role="status">{t("profile:story.waiting", { count: waitingCount })}</p>
          <div className="flex flex-wrap items-center gap-3">
            {hint !== undefined && <p id={HINT_ID}>{hint}</p>}
            <Button
              size="small"
              variant="primary"
              disabled={!canConfirm || isConfirming}
              aria-describedby={hint === undefined ? undefined : HINT_ID}
              onClick={() => void confirm()}
            >
              {t("story:looksRight")}
            </Button>
          </div>
        </div>
      )}
      <ErrorNotice error={error} />
      <StoryPage items={story.data} onEditingChange={setIsEditing} />
    </div>
  );
}
