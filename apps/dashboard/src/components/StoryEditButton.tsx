// The pencil next to a line, job, project or degree. It takes the focus when its form closes or the item comes back, so
// a person using the keyboard is not sent to the top of the page.
import type { StoryItem } from "@jobgoblin/schemas";
import { Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { nameWithOrganization } from "@/lib/storyGroups";
import { Button } from "./ui/Button";
import type { StoryPageControls } from "./useStoryPage";

export function StoryEditButton({ item, formKey, page }: { item: StoryItem; formKey: string; page: StoryPageControls }) {
  const { t } = useTranslation();
  return (
    <Button
      size="small"
      variant="quiet"
      className="-my-2.5 w-11 px-0"
      aria-label={t("story:editLabel", { name: nameWithOrganization(item) })}
      autoFocus={page.focusKey === formKey}
      onClick={() => page.openForm(formKey)}
    >
      <Pencil aria-hidden="true" className="size-4" />
    </Button>
  );
}
