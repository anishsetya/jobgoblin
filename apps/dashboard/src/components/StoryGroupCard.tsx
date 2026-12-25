// An experience or project with its achievements under it, as one panel. "Confirm all" confirms every
// item in the panel that is still waiting, so a person who agrees with a whole job does not click it ten times.
import type { ReactNode } from "react";
import type { StoryGroup } from "@/lib/storyGroups";
import { ConfirmAllButton } from "./ConfirmAllButton";
import { StoryItemCard } from "./StoryItemCard";

type StoryGroupCardProps = {
  group: StoryGroup;
  // The achievements to list. In the setup wizard this is only the ones still waiting.
  visibleChildren: StoryGroup["children"];
  // Shown at the foot of the panel, such as "Tell us more about this job" (#54).
  footer?: ReactNode;
};

export function StoryGroupCard({ group, visibleChildren, footer }: StoryGroupCardProps) {
  const waitingItems = [group.parent, ...group.children].filter((item) => item.status === "pending");

  return (
    <li className="rounded-card bg-surface shadow-card">
      <div className="p-5">
        <StoryItemCard item={group.parent} />
      </div>

      {visibleChildren.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {visibleChildren.map((child) => (
            <li key={child.id} className="py-4 pr-5 pl-9">
              <StoryItemCard item={child} />
            </li>
          ))}
        </ul>
      )}

      {(waitingItems.length > 1 || (footer !== undefined && footer !== null)) && (
        <div className="flex flex-wrap items-start gap-3 border-t border-line px-5 py-4">
          {waitingItems.length > 1 && <ConfirmAllButton items={waitingItems} />}
          {footer}
        </div>
      )}
    </li>
  );
}
