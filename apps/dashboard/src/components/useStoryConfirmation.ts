// "Looks right": what the button of the Your story page confirms, when it is on, and why it is off. Setup step 5 and
// Profile share it, so both keep the same promise: only what is on the page is confirmed.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useConfirmStoryItems, useStory, useStoryChecks } from "@/api/story";
import { useStoryRunToShow } from "@/api/storyInterview";
import { storyButtonState } from "@/lib/storyButton";

export function useStoryConfirmation() {
  const { t } = useTranslation();
  const story = useStory();
  const checks = useStoryChecks();
  const run = useStoryRunToShow();
  const confirmItems = useConfirmStoryItems();
  const [isEditing, setIsEditing] = useState(false);

  const items = story.data ?? [];
  const waitingIds = items.filter((item) => item.status === "pending").map((item) => item.id);
  const { isOn, hint } = storyButtonState({
    isUpToDate: story.isSuccess && checks.isSuccess && !story.isFetching && !checks.isFetching,
    hasItems: items.some((item) => item.status !== "rejected"),
    isWriting: run !== null && (run.status === "queued" || run.status === "running"),
    isEditing,
  });

  async function confirm(onConfirmed?: () => void): Promise<void> {
    if (waitingIds.length > 0) {
      try {
        await confirmItems.mutateAsync(waitingIds);
      } catch {
        return; // `error` says what went wrong
      }
    }
    onConfirmed?.();
  }

  return {
    story,
    waitingCount: waitingIds.length,
    canConfirm: isOn,
    hint: hint === null ? undefined : t(`story:hint.${hint}`),
    confirm,
    isConfirming: confirmItems.isPending,
    error: confirmItems.error,
    setIsEditing,
  };
}
