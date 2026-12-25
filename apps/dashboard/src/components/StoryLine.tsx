// One line of the Your story page: its words and a pencil. The pencil opens the form in place, where the line can also
// be left out, so each line shows a single control. A suggested change also says which line it would replace.
import type { StoryItem } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { StoryEditButton } from "./StoryEditButton";
import { StoryItemForm } from "./StoryItemForm";
import { StoryLeftOutHere } from "./StoryLeftOutHere";
import type { StoryPageControls } from "./useStoryPage";

export function StoryLine({ item, page }: { item: StoryItem; page: StoryPageControls }) {
  const { t } = useTranslation();
  if (page.isLeftOutHere(item.id)) return <StoryLeftOutHere item={item} page={page} />;
  if (page.isFormOpen(item.id)) {
    return (
      <StoryItemForm item={item} onSaved={() => page.finishForms(item)} onCancel={() => page.cancelForm(item.id)} onLeaveOut={() => page.leaveOut(item)} />
    );
  }
  const replaced = page.replacedWords(item);
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 wrap-anywhere">
        <p>{item.data.text}</p>
        {replaced !== null && <p className="text-sm text-muted">{t("common:story.replaces", { text: replaced })}</p>}
      </div>
      <StoryEditButton item={item} formKey={item.id} page={page} />
    </div>
  );
}
