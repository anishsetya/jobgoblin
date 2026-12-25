// A job, project or degree on the Your story page: its name, where and when, and the lines under it.
import type { StoryItem } from "@jobgoblin/schemas";
import type { ReactNode } from "react";
import { formatStoryDateRange } from "@/lib/format";
import { nameWithOrganization, type StoryGroup } from "@/lib/storyGroups";
import { StoryEditButton } from "./StoryEditButton";
import { StoryItemForm } from "./StoryItemForm";
import { StoryLeftOutHere } from "./StoryLeftOutHere";
import { StoryLine } from "./StoryLine";
import type { StoryPageControls } from "./useStoryPage";

type StoryEntryProps = {
  group: StoryGroup;
  page: StoryPageControls;
  // Shown under the lines, such as "Tell us more about this".
  footer?: ReactNode;
};

function describePlaceAndTime({ data }: StoryItem): string {
  const dates = formatStoryDateRange(data.startDate, data.endDate);
  return [data.location, dates].filter((part) => part !== undefined && part !== "").join(" | ");
}

export function StoryEntry({ group, page, footer }: StoryEntryProps) {
  const { parent, children } = group;
  if (page.isLeftOutHere(parent.id)) return <StoryLeftOutHere item={parent} page={page} />;

  const placeAndTime = describePlaceAndTime(parent);
  return (
    <div className="space-y-1">
      {page.isFormOpen(parent.id) ? (
        <StoryItemForm
          item={parent}
          onSaved={() => page.finishForms(parent)}
          onCancel={() => page.cancelForm(parent.id)}
          onLeaveOut={() => page.leaveOut(parent)}
        />
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="heading-card wrap-anywhere">{nameWithOrganization(parent)}</h3>
            {placeAndTime !== "" && <p className="text-sm text-muted">{placeAndTime}</p>}
          </div>
          <StoryEditButton item={parent} formKey={parent.id} page={page} />
        </div>
      )}
      {children.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {children.map((line) => (
            <li key={line.id}>
              <StoryLine item={line} page={page} />
            </li>
          ))}
        </ul>
      )}
      {footer}
    </div>
  );
}
