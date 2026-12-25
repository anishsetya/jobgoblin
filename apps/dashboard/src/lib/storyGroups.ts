// Arranges the flat list of Your story items the way a resume reads: each experience or project with
// its achievements under it, then the loose items (headlines, summaries, skills, education).
// Left-out (rejected) items are not in it, except those the page keeps in place, so Undo is where the item was.
import type { StoryItem } from "@jobgoblin/schemas";

export type StoryGroup = {
  parent: StoryItem; // an experience or a project
  children: StoryItem[]; // its achievements
};

export type GroupedStory = {
  experiences: StoryGroup[];
  projects: StoryGroup[];
  headlines: StoryItem[];
  summaries: StoryItem[];
  skills: StoryItem[];
  education: StoryItem[];
  // Achievements whose experience or project is missing. They are shown so they are not lost.
  orphans: StoryItem[];
};

// The items that stand in their place on the page. A suggested change is shown with the lines to check, because next to
// the line it would replace it looks like a copy. As soon as it is not shown there (the person edited it, or left it out
// just now) it stands in its place, so nothing can be confirmed that is not on the page.
export function itemsInPlace(items: readonly StoryItem[], toCheckIds: ReadonlySet<string>, leftOutHere: ReadonlySet<string>): StoryItem[] {
  return items.filter((item) => {
    const isShownAbove = item.editOf != null && item.status === "pending" && toCheckIds.has(item.id) && !leftOutHere.has(item.id);
    return !isShownAbove;
  });
}

export function groupStory(items: readonly StoryItem[], keptInPlace: ReadonlySet<string> = new Set()): GroupedStory {
  const keptItems = items.filter((item) => item.status !== "rejected" || keptInPlace.has(item.id));
  const parentIds = new Set(keptItems.filter(isParentKind).map((item) => item.id));

  function groupsOfKind(kind: "experience" | "project"): StoryGroup[] {
    return keptItems
      .filter((item) => item.kind === kind)
      .map((parent) => ({
        parent,
        children: keptItems.filter((item) => item.kind === "achievement" && item.parentId === parent.id),
      }));
  }

  return {
    experiences: groupsOfKind("experience"),
    projects: groupsOfKind("project"),
    headlines: keptItems.filter((item) => item.kind === "headline"),
    summaries: keptItems.filter((item) => item.kind === "summary"),
    skills: keptItems.filter((item) => item.kind === "skill"),
    education: keptItems.filter((item) => item.kind === "education"),
    orphans: keptItems.filter(
      (item) => item.kind === "achievement" && (item.parentId === null || !parentIds.has(item.parentId)),
    ),
  };
}

function isParentKind(item: StoryItem): boolean {
  return item.kind === "experience" || item.kind === "project";
}

// The short name of an item for headings and button labels: a role or project name, else its text.
export function summaryOf(item: StoryItem): string {
  return item.data.title ?? item.data.text;
}

// A job or project with where it was: "Software Engineer, Northwind Logistics". Two jobs often share a title.
export function nameWithOrganization(item: StoryItem): string {
  const parts = [item.data.title, item.data.organization].filter((part) => part !== undefined && part !== "");
  return parts.length === 0 ? item.data.text : parts.join(", ");
}
