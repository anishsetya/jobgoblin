// "Left out (n)": what the person left out earlier, each with Bring back. A job stands for its lines too, and brings
// them back with it. What was left out since the page was opened has its Undo in place, so it is not repeated here.
import type { StoryItem } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { nameWithOrganization } from "@/lib/storyGroups";
import { Button } from "./ui/Button";
import type { StoryPageControls } from "./useStoryPage";

export function LeftOutList({ items, page }: { items: StoryItem[]; page: StoryPageControls }) {
  const { t } = useTranslation();
  const leftOut = items.filter((item) => item.status === "rejected" && !page.isLeftOutHere(item.id));
  const leftOutIds = new Set(leftOut.map((item) => item.id));
  const shown = leftOut.filter((item) => item.parentId === null || !leftOutIds.has(item.parentId));
  if (shown.length === 0) return null;

  return (
    <details className="min-w-0 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center text-muted">{t("story:leftOut", { count: shown.length })}</summary>
      <ul className="space-y-1">
        {shown.map((item) => {
          const name = nameWithOrganization(item);
          return (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-3">
              <span className="min-w-0 wrap-anywhere">{name}</span>
              <Button size="small" variant="tertiary" aria-label={t("story:bringBackLabel", { name })} onClick={() => page.bringBack(item)}>
                {t("story:bringBack")}
              </Button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
