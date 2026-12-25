// Whether Your story already holds what a run proposes, so reading a resume a second time adds only what is new (#80).
// Items are compared by what names them, not by a job's summary, which a run may write in other words each time.
// Left-out items count too: the person decided about them, and a second reading must not undo that.
// Spec: docs/superpowers/specs/2026-12-24-one-page-story-check-design.md.
import type { StoryItem } from "@jobgoblin/schemas";
import { flattenForComparison } from "./storyCheck";

export type NamedStoryItem = Pick<StoryItem, "kind" | "data" | "parentId">;

// `parentId` of the proposed item is the id its job or project has in Your story.
export function findKnownStoryItem(proposed: NamedStoryItem, existing: readonly StoryItem[]): StoryItem | null {
  const sameKind = existing.filter((item) => item.kind === proposed.kind);
  if (proposed.kind === "experience") return findKnownJob(proposed, sameKind);
  return sameKind.find((item) => hasSameName(proposed, item)) ?? null;
}

// The person may have corrected a job's title or added its dates, so either one is enough. With both dates given and
// different, they are two stints at one company. When several match, the one with the same title is meant.
function findKnownJob(proposed: NamedStoryItem, jobs: readonly StoryItem[]): StoryItem | null {
  const { title, startDate, organization } = proposed.data;
  const atSamePlace = jobs.filter((job) => saysTheSame(job.data.organization, organization));
  const matches = atSamePlace.filter((job) => {
    if (startDate !== undefined && job.data.startDate !== undefined) return job.data.startDate === startDate;
    return saysTheSame(job.data.title, title);
  });
  return matches.find((job) => saysTheSame(job.data.title, title)) ?? matches[0] ?? null;
}

function hasSameName(left: NamedStoryItem, right: NamedStoryItem): boolean {
  switch (left.kind) {
    case "project":
      return saysTheSame(left.data.title, right.data.title);
    case "education":
      return saysTheSame(left.data.title, right.data.title) && saysTheSame(left.data.organization, right.data.organization);
    case "achievement":
      return left.parentId === right.parentId && saysTheSame(left.data.text, right.data.text);
    default:
      return saysTheSame(left.data.text, right.data.text);
  }
}

function saysTheSame(left: string | undefined, right: string | undefined): boolean {
  return flattenForComparison(left ?? "") === flattenForComparison(right ?? "");
}
