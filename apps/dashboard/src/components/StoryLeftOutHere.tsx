// What stands in place of an item the person has just left out: its name, crossed out, and Undo.
import type { StoryItem } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { nameWithOrganization } from "@/lib/storyGroups";
import { Button } from "./ui/Button";
import type { StoryPageControls } from "./useStoryPage";

export function StoryLeftOutHere({ item, page }: { item: StoryItem; page: StoryPageControls }) {
  const { t } = useTranslation();
  const name = nameWithOrganization(item);
  return (
    <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
      <span>{t("story:leftOutHere")}</span>
      <span className="min-w-0 line-through wrap-anywhere">{name}</span>
      <Button size="small" variant="tertiary" autoFocus aria-label={t("story:undoLabel", { name })} onClick={() => page.undo(item)}>
        {t("story:undo")}
      </Button>
    </div>
  );
}
