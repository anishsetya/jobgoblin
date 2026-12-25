// Profile > Your story: the same page as setup step 5. Only confirmed items are ever used in a resume or a fit score
// (PRD P2), so while something waits, a notice says so and "Looks right" confirms what is on the page.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useConfirmStoryItems, useStory } from "@/api/story";
import { useActiveStoryRun } from "@/api/storyInterview";
import { ErrorNotice } from "@/components/ErrorNotice";
import { LoadingNote } from "@/components/LoadingNote";
import { StoryPage } from "@/components/StoryPage";
import { Button } from "@/components/ui/Button";

export function StoryTab() {
  const { t } = useTranslation();
  const story = useStory();
  const isWriting = useActiveStoryRun() !== null;
  const confirmItems = useConfirmStoryItems();
  const [isEditing, setIsEditing] = useState(false);

  if (story.isPending) return <LoadingNote />;
  if (story.isError) return <ErrorNotice error={story.error} onRetry={() => void story.refetch()} />;

  const waitingIds = story.data.filter((item) => item.status === "pending").map((item) => item.id);

  return (
    <div className="space-y-6">
      <p className="max-w-reading text-muted">{t("profile:story.intro")}</p>
      {waitingIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-notice border border-flag-line bg-flag-soft px-4 py-3 text-sm text-flag">
          <p role="status">{t("profile:story.waiting", { count: waitingIds.length })}</p>
          <Button size="small" variant="primary" disabled={isWriting || isEditing || confirmItems.isPending} onClick={() => confirmItems.mutate(waitingIds)}>
            {t("story:looksRight")}
          </Button>
        </div>
      )}
      <ErrorNotice error={confirmItems.error} />
      <StoryPage items={story.data} onEditingChange={setIsEditing} />
    </div>
  );
}
