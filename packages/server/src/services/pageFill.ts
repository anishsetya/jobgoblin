// How full a draft's one page is, and what that means (#56). Only "more than one page" used to be refused, so
// a resume that filled a third of the page passed and looked unfinished. Now a page under MIN_PAGE_FILL is
// refused while Your story has confirmed achievements the draft leaves out (the run is told which are strongest),
// and accepted with a note for Review when there is nothing more to add (Your story is short: #54).
// A request edit may ask for fewer lines ("keep the three strongest"), so for one the short page is only noted.
// Spec: ARCHITECTURE.md section 8.4 (step 4).
import type { DraftNote, ResumeBody, ResumeCheckError, StoryItem } from "@jobgoblin/schemas";
import { achievementStrength, findBannedTerms } from "@jobgoblin/core";
import { getProfileSection, listAllMustHaves } from "@jobgoblin/storage";
import type { ServerContext } from "../context";

export const MIN_PAGE_FILL = 0.85;
const UNUSED_TO_NAME = 4; // how many unused achievements the error names, strongest first

export type PageFillVerdict = { errors: ResumeCheckError[]; notes: DraftNote[] };

export function judgePageFill(
  ctx: ServerContext,
  input: { body: ResumeBody; pageFill: number; usableItems: readonly StoryItem[]; isEditRequest: boolean },
): PageFillVerdict {
  if (input.pageFill >= MIN_PAGE_FILL) return { errors: [], notes: [] };
  const percent = Math.round(input.pageFill * 100);
  const bannedTerms = getProfileSection(ctx.db, "rules").bannedTerms;
  const unused = unusedAchievements(input.body, input.usableItems).filter((item) => !hasBannedTerm(item, bannedTerms));

  if (unused.length > 0 && !input.isEditRequest) {
    const demand = listAllMustHaves(ctx.db);
    const strongest = [...unused].sort((a, b) => achievementStrength(b, demand) - achievementStrength(a, demand)).slice(0, UNUSED_TO_NAME);
    const named = strongest.map((item) => `"${item.id}" ("${item.data.text}")`).join(", ");
    const message =
      `The page is only ${percent}% full and Your story has ${unused.length} confirmed achievement(s) this resume leaves out. ` +
      `Add the ones that help this job most, under their own entries, until the page is nearly full. Strongest unused: ${named}.`;
    return { errors: [{ code: "page-short", path: "resume", message }], notes: [] };
  }
  if (unused.length > 0) return { errors: [], notes: [] }; // a request edit chose a shorter page

  const message =
    `The page is ${percent}% full because Your story has nothing more that can go on it. ` +
    "Tell Jobgoblin more about your work in Profile, Your story, and resumes will have more to choose from.";
  return { errors: [], notes: [{ code: "short-page", message, path: null }] };
}

// A line with a banned word can't go on the page as it is, so it doesn't count as something left to add.
function hasBannedTerm(item: StoryItem, bannedTerms: readonly string[]): boolean {
  return findBannedTerms([{ path: item.id, text: item.data.text }], bannedTerms).length > 0;
}

// Confirmed achievements the draft does not show, under an experience or project that may be used.
function unusedAchievements(body: ResumeBody, usableItems: readonly StoryItem[]): StoryItem[] {
  const shown = new Set([...body.sections.experience, ...body.sections.projects].flatMap((entry) => entry.bullets.map((bullet) => bullet.src)));
  const usableParents = new Set(usableItems.filter((item) => item.kind === "experience" || item.kind === "project").map((item) => item.id));
  return usableItems.filter(
    (item) => item.kind === "achievement" && !shown.has(item.id) && item.parentId !== null && usableParents.has(item.parentId),
  );
}
