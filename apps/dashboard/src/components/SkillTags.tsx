// Skills as small tags. The x leaves one out; it stays in place, crossed out, until the page is closed.
import type { StoryItem } from "@jobgoblin/schemas";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/Button";
import type { StoryPageControls } from "./useStoryPage";

export function SkillTags({ skills, page }: { skills: StoryItem[]; page: StoryPageControls }) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap gap-2">
      {skills.map((skill) => {
        const name = skill.data.text;
        const isLeftOut = page.isLeftOutHere(skill.id);
        return (
          <li key={skill.id} className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full bg-surface-muted pr-1 pl-3.5 text-sm">
            <span className={isLeftOut ? "min-w-0 text-muted line-through wrap-anywhere" : "min-w-0 wrap-anywhere"}>{name}</span>
            {isLeftOut ? (
              <Button size="small" variant="tertiary" className="min-h-8" autoFocus aria-label={t("story:undoLabel", { name })} onClick={() => page.undo(skill)}>
                {t("story:undo")}
              </Button>
            ) : (
              <Button
                size="small"
                variant="quiet"
                className="min-h-8 w-8 px-0"
                aria-label={t("story:leaveOutLabel", { name })}
                autoFocus={page.focusKey === skill.id}
                onClick={() => page.leaveOut(skill)}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
