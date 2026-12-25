// One line of the Your story page: its words and a pencil. The pencil opens the form in place, where the line can also
// be left out, so each line shows a single control.
import type { StoryItem } from "@jobgoblin/schemas";
import { StoryEditButton } from "./StoryEditButton";
import { StoryItemForm } from "./StoryItemForm";
import { StoryLeftOutHere } from "./StoryLeftOutHere";
import type { StoryPageControls } from "./useStoryPage";

export function StoryLine({ item, page }: { item: StoryItem; page: StoryPageControls }) {
  if (page.isLeftOutHere(item.id)) return <StoryLeftOutHere item={item} page={page} />;
  if (page.isFormOpen(item.id)) {
    return <StoryItemForm item={item} onDone={() => page.closeForm(item.id)} onLeaveOut={() => page.leaveOut(item)} />;
  }
  return (
    <div className="flex items-start justify-between gap-3">
      <p className="min-w-0 wrap-anywhere">{item.data.text}</p>
      <StoryEditButton item={item} formKey={item.id} page={page} />
    </div>
  );
}
