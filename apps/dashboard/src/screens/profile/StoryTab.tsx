// Profile > Your story: every experience, project, achievement, skill and headline, with what is still
// waiting for the person's confirmation. Only confirmed items are ever used in a resume or a fit score (PRD P2).
import { useTranslation } from "react-i18next";
import { useStory } from "@/api/story";
import { AddStoryItemDialog } from "@/components/AddStoryItemDialog";
import { ConfirmAllButton } from "@/components/ConfirmAllButton";
import { EmptyState } from "@/components/EmptyState";
import { ErrorNotice } from "@/components/ErrorNotice";
import { LoadingNote } from "@/components/LoadingNote";
import { StoryList } from "@/components/StoryList";
import { TellUsMoreDialog } from "@/components/TellUsMoreDialog";

export function StoryTab() {
  const { t } = useTranslation();
  const story = useStory();

  if (story.isPending) return <LoadingNote />;
  if (story.isError) return <ErrorNotice error={story.error} onRetry={() => void story.refetch()} />;

  const items = story.data;
  const waitingCount = items.filter((item) => item.status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-reading text-muted">{t("profile:story.intro")}</p>
        <AddStoryItemDialog items={items} />
      </div>

      {waitingCount > 0 && (
        <div className="space-y-3 rounded-notice border border-flag-line bg-flag-soft px-4 py-3 text-sm text-flag">
          <p role="status">{t("profile:story.waiting", { count: waitingCount })}</p>
          <ConfirmAllButton items={items} label={(count) => t("setup:story.confirmAllWaiting", { count })} />
        </div>
      )}

      {items.filter((item) => item.status !== "rejected").length === 0 ? (
        <EmptyState title={t("profile:story.empty.title")} description={t("profile:story.empty.description")} />
      ) : (
        <StoryList
          items={items}
          mode="all"
          groupFooter={(group) => (group.parent.status === "confirmed" ? <TellUsMoreDialog item={group.parent} /> : null)}
        />
      )}
    </div>
  );
}
