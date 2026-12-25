// When the button that confirms Your story is on, why it is off, and which story run the page shows. Plain functions,
// so the rule "only what is on the screen can be confirmed" is tested without a browser.
// Truthfulness control: while anything is being read again, the page may not show everything that waits.
// Spec: docs/superpowers/specs/2026-12-24-one-page-story-check-design.md (rules 1 and 7).
import type { Run } from "@jobgoblin/schemas";

export type StoryButtonInput = {
  // The story and its checks are both loaded, and neither is being read again.
  isUpToDate: boolean;
  hasItems: boolean;
  isWriting: boolean; // Claude is writing lines the person asked for
  isEditing: boolean; // a form is open, perhaps with words that are not saved
};

export type StoryButtonHint = "writing" | "editing" | "empty";

export function storyButtonState(input: StoryButtonInput): { isOn: boolean; hint: StoryButtonHint | null } {
  if (input.isWriting) return { isOn: false, hint: "writing" };
  if (input.isEditing) return { isOn: false, hint: "editing" };
  if (!input.isUpToDate) return { isOn: false, hint: null };
  return input.hasItems ? { isOn: true, hint: null } : { isOn: false, hint: "empty" };
}

const NEEDS_A_LOOK: readonly Run["status"][] = ["queued", "running", "failed", "blocked", "interrupted"];

// The newest story run while it works, and also when it stopped early: a person who closed the window would otherwise
// never learn why no lines came.
export function storyRunToShow(runs: readonly Run[]): Run | null {
  const newestFirst = runs.filter((run) => run.kind === "story").sort((left, right) => right.queuedAt.localeCompare(left.queuedAt));
  const newest = newestFirst[0];
  return newest !== undefined && NEEDS_A_LOOK.includes(newest.status) ? newest : null;
}
