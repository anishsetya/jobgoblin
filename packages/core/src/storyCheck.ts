// Which waiting items of Your story need a look before the person confirms the page (#86). A resume that was read well
// is copied word for word, so plain code compares each item with the saved resume text and points out only what
// differs, what a run left a note on, and a job with no dates. Everything else the person can take in at a glance.
// Truthfulness control: a line a run reworded is never shown as if it were the person's own.
// Spec: docs/superpowers/specs/2026-12-24-one-page-story-check-design.md.
import type { StoryCheck, StoryItem } from "@jobgoblin/schemas";
import { escapeRegExp } from "./textHelpers";

// Shorter text could match by chance once the spaces are gone ("go" in "category").
const FEWEST_CHARACTERS_WITHOUT_SPACES = 20;

const LEADING_BULLET = /^\s*[•·▪*\-\u2010-\u2015]\s+/;

// Removes only differences a reader would not call a change: capitals, spaces and line breaks, kinds of dash and
// quote, bullets, and a mark at the very end.
export function flattenForComparison(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[•·▪]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.;,]+$/, "");
}

// A PDF breaks words across lines ("ship-" / "ment"). A hyphen between digits stays: "3-4" is not "34".
function withoutSpacesAndHyphens(text: string): string {
  return flattenForComparison(text).replace(/(?<!\d)-|-(?!\d)|\s/g, "");
}

// Whether the source says this, as whole words: "Go" is not in "Google", and "C" is not in "C++".
export function isInSource(text: string, source: string): boolean {
  const wanted = flattenForComparison(text);
  if (wanted === "") return true;
  const asWholeWords = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(wanted)}(?![\\p{L}\\p{N}+#])`, "u");
  if (asWholeWords.test(flattenForComparison(source))) return true;

  const joined = withoutSpacesAndHyphens(text);
  return joined.length >= FEWEST_CHARACTERS_WITHOUT_SPACES && withoutSpacesAndHyphens(source).includes(joined);
}

// At most one check per item, in the order of the items. `sources` are the texts a setup run read.
export function findStoryChecks(items: readonly StoryItem[], sources: readonly string[]): StoryCheck[] {
  const checks: StoryCheck[] = [];
  for (const item of items) {
    const check = item.status === "pending" ? checkItem(item, sources) : null;
    if (check !== null) checks.push(check);
  }
  return checks;
}

function checkItem(item: StoryItem, sources: readonly string[]): StoryCheck | null {
  if (item.note != null && item.note !== "") return { itemId: item.id, reason: "noted", closestLine: null };

  // Changed since it was proposed: the person has already looked at it, and its words are theirs.
  if (item.updatedAt !== item.createdAt) return null;
  if (item.kind === "experience" && item.data.startDate === undefined && item.data.endDate === undefined) {
    return { itemId: item.id, reason: "no-dates", closestLine: null };
  }

  const parts = partsFromTheResume(item);
  const isCopied = sources.length === 0 || parts.every((part) => sources.some((source) => isInSource(part, source)));
  return isCopied ? null : { itemId: item.id, reason: "reworded", closestLine: findClosestLine(parts.join(" "), sources) };
}

// A run may write the summary of a job, project or degree itself, so those are compared by their facts.
function partsFromTheResume(item: StoryItem): string[] {
  const { text, title, organization, location } = item.data;
  const hasHeading = item.kind === "experience" || item.kind === "project" || item.kind === "education";
  const parts = hasHeading ? [title, organization, location] : [text];
  return parts.filter((part) => part !== undefined);
}

function wordsOf(text: string): Set<string> {
  return new Set(flattenForComparison(text).match(/[\p{L}\p{N}+#%$€£₹.]+/gu) ?? []);
}

// The line of the resume holding the largest share of the item's words, or null when no line has more than half.
function findClosestLine(text: string, sources: readonly string[]): string | null {
  const wanted = wordsOf(text);
  let closest: string | null = null;
  let mostShared = wanted.size / 2;

  for (const line of sources.flatMap((source) => source.split("\n"))) {
    const shared = [...wordsOf(line)].filter((word) => wanted.has(word)).length;
    if (shared > mostShared) {
      closest = line.replace(LEADING_BULLET, "").trim();
      mostShared = shared;
    }
  }
  return closest;
}
