// "Confirm all": confirms every listed item that is still waiting, in one request. Used for the whole of Your
// story, for one job or project, and for the Skills, Education and Headline sections, because confirming each
// item one by one took most of the clicks in setup, and a person who confirmed every job but none of the
// achievements under it got resumes with no bullets (#4, #51). Edit and Drop stay on every item.
import type { StoryItem } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { useConfirmStoryItems } from "@/api/story";
import { ErrorNotice } from "./ErrorNotice";
import { Button } from "./ui/Button";

type ConfirmAllButtonProps = {
  items: StoryItem[]; // any items; only the waiting ones are confirmed and counted
  label?: (count: number) => string; // defaults to "Confirm all N items"
};

export function ConfirmAllButton({ items, label }: ConfirmAllButtonProps) {
  const { t } = useTranslation();
  const confirmItems = useConfirmStoryItems();

  const waiting = items.filter((item) => item.status === "pending");
  if (waiting.length === 0) return null;
  const text = label === undefined ? t("common:story.confirmAll", { count: waiting.length }) : label(waiting.length);

  return (
    <div className="space-y-2">
      <Button
        size="small"
        disabled={confirmItems.isPending}
        onClick={() => confirmItems.mutate(waiting.map((item) => item.id))}
      >
        {text}
      </Button>
      <ErrorNotice error={confirmItems.error} />
    </div>
  );
}
