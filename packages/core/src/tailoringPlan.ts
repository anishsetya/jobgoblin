// The tailoring plan rules. A tailor run reads the whole posting and records a plan before it drafts; these
// functions check that plan against Your story (every "covered" claim must be readable in the items it
// cites, every "gap" must really be missing) and then check each draft against the plan (the best
// achievements are on it, enough covered keywords are readable, no gap is claimed).
// Truthfulness control: a plan cannot claim coverage the story does not show, so the coverage check can
// only be met with confirmed facts. Spec: ARCHITECTURE.md section 8.4 (tailoring plan).
import {
  BEST_ITEMS_REQUIRED_ON_RESUME,
  MIN_KEYWORD_COVERAGE,
  type KeywordCoverage,
  type ResumeBody,
  type ResumeCheckError,
  type StoryItem,
  type StoryItemKind,
  type TailoringPlanContent,
  type TailoringPlanError,
} from "@jobgoblin/schemas";
import { mentionsTerm } from "./facts";

// ---------------------------------------------------------------------------------------------
// The plan against Your story
// ---------------------------------------------------------------------------------------------

const COVERING_KINDS: readonly StoryItemKind[] = ["achievement", "skill", "experience", "project", "headline", "summary"];

export function checkTailoringPlan(plan: TailoringPlanContent, storyItems: readonly StoryItem[]): TailoringPlanError[] {
  const confirmed = storyItems.filter((item) => item.status === "confirmed");
  const achievements = confirmed.filter((item) => item.kind === "achievement");
  if (achievements.length === 0) return [noAchievementsError()];

  const byId = new Map(confirmed.map((item) => [item.id, item]));
  return [
    ...checkAccounting(plan),
    ...checkCovered(plan, byId),
    ...checkGaps(plan, confirmed),
    ...checkBestItems(plan, byId),
  ];
}

function noAchievementsError(): TailoringPlanError {
  return {
    code: "no-achievements",
    path: "storyItems",
    message:
      "Your story has no confirmed achievements, so this resume would have no bullets. Do not draft it. " +
      "Call complete_task with outcome failed and the note: Confirm your achievements in Profile, Your story, then press Tailor again.",
  };
}

// Every must-have is either covered or a gap, and nothing is covered or a gap that is not a must-have.
function checkAccounting(plan: TailoringPlanContent): TailoringPlanError[] {
  const errors: TailoringPlanError[] = [];
  const mustHaves = new Set(plan.mustHaves.map(sameWords));
  const accounted = new Set([...plan.covered.map((entry) => sameWords(entry.mustHave)), ...plan.gaps.map(sameWords)]);

  plan.mustHaves.forEach((mustHave, index) => {
    if (accounted.has(sameWords(mustHave))) return;
    const message = `The must-have "${mustHave}" is neither covered nor a gap. Add it to covered (with the items that show it) or to gaps.`;
    errors.push({ code: "plan-unaccounted", path: `mustHaves[${index}]`, message });
  });
  plan.covered.forEach((entry, index) => {
    if (mustHaves.has(sameWords(entry.mustHave))) return;
    const message = `Covered entry ${index + 1} is for "${entry.mustHave}", which is not in mustHaves. Use the must-have's exact words.`;
    errors.push({ code: "plan-unaccounted", path: `covered[${index}].mustHave`, message });
  });
  plan.gaps.forEach((gap, index) => {
    if (mustHaves.has(sameWords(gap))) return;
    const message = `The gap "${gap}" is not in mustHaves. Use the must-have's exact words.`;
    errors.push({ code: "plan-unaccounted", path: `gaps[${index}]`, message });
  });
  return errors;
}

// A covered keyword must be readable in at least one of the confirmed items it cites.
function checkCovered(plan: TailoringPlanContent, byId: ReadonlyMap<string, StoryItem>): TailoringPlanError[] {
  const errors: TailoringPlanError[] = [];

  plan.covered.forEach((entry, entryIndex) => {
    const cited: StoryItem[] = [];
    entry.itemIds.forEach((itemId, idIndex) => {
      const item = byId.get(itemId);
      if (item === undefined || !COVERING_KINDS.includes(item.kind)) {
        const message = `Covered entry ${entryIndex + 1} cites "${itemId}", which is not a confirmed achievement, skill, experience or project.`;
        errors.push({ code: "plan-untraced", path: `covered[${entryIndex}].itemIds[${idIndex}]`, message });
        return;
      }
      cited.push(item);
    });

    const showsKeyword = cited.some((item) => mentionsTerm(printedTextOfItem(item), entry.keyword));
    if (cited.length > 0 && !showsKeyword) {
      const message =
        `"${entry.keyword}" is not in the text of the items covered entry ${entryIndex + 1} cites. ` +
        "Write the keyword exactly as the item spells it, cite an item that shows it, or move the must-have to gaps.";
      errors.push({ code: "plan-keyword", path: `covered[${entryIndex}].keyword`, message });
    }
  });
  return errors;
}

// A gap must really be missing: if a confirmed item names it, it belongs under covered.
function checkGaps(plan: TailoringPlanContent, confirmed: readonly StoryItem[]): TailoringPlanError[] {
  const errors: TailoringPlanError[] = [];

  plan.gaps.forEach((gap, index) => {
    const shownIn = confirmed.find((item) => mentionsTerm(printedTextOfItem(item), gap));
    if (shownIn === undefined) return;
    const message = `"${gap}" is in your story item "${shownIn.id}" ("${shownIn.data.text}"). Move it from gaps to covered.`;
    errors.push({ code: "plan-gap-in-story", path: `gaps[${index}]`, message });
  });
  return errors;
}

function checkBestItems(plan: TailoringPlanContent, byId: ReadonlyMap<string, StoryItem>): TailoringPlanError[] {
  const errors: TailoringPlanError[] = [];
  if (plan.bestItemIds.length === 0) {
    errors.push({ code: "plan-untraced", path: "bestItemIds", message: "Name the achievements that fit this job best, strongest first." });
  }
  plan.bestItemIds.forEach((itemId, index) => {
    if (byId.get(itemId)?.kind === "achievement") return;
    const message = `Best item ${index + 1} is "${itemId}", which is not a confirmed achievement. Use achievement ids from storyItems.`;
    errors.push({ code: "plan-untraced", path: `bestItemIds[${index}]`, message });
  });
  return errors;
}

// The achievements every draft must show: the plan's first few, once each.
export function requiredBestItems(plan: TailoringPlanContent): string[] {
  return [...new Set(plan.bestItemIds)].slice(0, BEST_ITEMS_REQUIRED_ON_RESUME);
}

// How many covered keywords a draft must show at least.
export function keywordsRequired(plan: TailoringPlanContent): number {
  return Math.ceil(distinctKeywords(plan).length * MIN_KEYWORD_COVERAGE);
}

// ---------------------------------------------------------------------------------------------
// A draft against its plan
// ---------------------------------------------------------------------------------------------

export function checkDraftAgainstPlan(
  body: ResumeBody,
  plan: TailoringPlanContent,
  storyItems: readonly StoryItem[],
): ResumeCheckError[] {
  const byId = new Map(storyItems.map((item) => [item.id, item]));
  const printed = printedTextOfResume(body, byId);
  return [
    ...checkHasBullets(body, storyItems),
    ...checkBestItemsShown(body, plan, byId),
    ...checkKeywordCoverage(plan, printed, byId),
    ...checkNoGapClaimed(plan, body),
  ];
}

function checkHasBullets(body: ResumeBody, storyItems: readonly StoryItem[]): ResumeCheckError[] {
  const hasConfirmedAchievement = storyItems.some((item) => item.kind === "achievement" && item.status === "confirmed");
  if (!hasConfirmedAchievement || bulletIdsOf(body).size > 0) return [];
  return [{ code: "no-bullets", path: "sections", message: "The resume has no bullets. Add the plan's best achievements under their entries." }];
}

function checkBestItemsShown(body: ResumeBody, plan: TailoringPlanContent, byId: ReadonlyMap<string, StoryItem>): ResumeCheckError[] {
  const shown = bulletIdsOf(body);
  const errors: ResumeCheckError[] = [];

  for (const itemId of requiredBestItems(plan)) {
    if (shown.has(itemId)) continue;
    const item = byId.get(itemId);
    const message =
      `Your plan names "${itemId}" ("${item?.data.text ?? "an achievement"}") as one of the ${BEST_ITEMS_REQUIRED_ON_RESUME} best for this job, ` +
      "but it is not on the resume. Add it under its own entry, or record a new plan if it should not lead.";
    errors.push({ code: "best-missing", path: "sections", message });
  }
  return errors;
}

function checkKeywordCoverage(plan: TailoringPlanContent, printed: string, byId: ReadonlyMap<string, StoryItem>): ResumeCheckError[] {
  const coverage = measureCoverage(plan, printed);
  const required = keywordsRequired(plan);
  if (coverage.shown >= required) return [];

  const hints = coverage.missing.map((keyword) => `"${keyword}" (in ${itemsShowing(plan, keyword, byId)})`);
  const message =
    `The resume shows ${coverage.shown} of the ${coverage.total} keywords your plan covers and needs at least ${required}. ` +
    `Missing: ${hints.join(", ")}. Add those items, or keep the keyword when you reword them.`;
  return [{ code: "keywords", path: "resume", message }];
}

// A gap is a must-have the person does not have. Naming it on the resume would claim it.
function checkNoGapClaimed(plan: TailoringPlanContent, body: ResumeBody): ResumeCheckError[] {
  const errors: ResumeCheckError[] = [];
  for (const { path, text } of writtenTextsOf(body)) {
    for (const gap of plan.gaps) {
      if (!mentionsTerm(text, gap)) continue;
      const message = `This line mentions "${gap}", which your plan lists as a gap. Remove it: the resume must not claim a gap.`;
      errors.push({ code: "gap-claimed", path, message });
    }
  }
  return errors;
}

// The coverage of an accepted draft, reported back to the run and stored with nothing else.
export function measureKeywordCoverage(
  body: ResumeBody,
  plan: TailoringPlanContent,
  storyItems: readonly StoryItem[],
): KeywordCoverage {
  const byId = new Map(storyItems.map((item) => [item.id, item]));
  return measureCoverage(plan, printedTextOfResume(body, byId));
}

function measureCoverage(plan: TailoringPlanContent, printed: string): KeywordCoverage {
  const keywords = distinctKeywords(plan);
  const missing = keywords.filter((keyword) => !mentionsTerm(printed, keyword));
  return { shown: keywords.length - missing.length, total: keywords.length, missing };
}

function distinctKeywords(plan: TailoringPlanContent): string[] {
  const byWords = new Map<string, string>();
  for (const entry of plan.covered) {
    const key = sameWords(entry.keyword);
    if (!byWords.has(key)) byWords.set(key, entry.keyword);
  }
  return [...byWords.values()];
}

function itemsShowing(plan: TailoringPlanContent, keyword: string, byId: ReadonlyMap<string, StoryItem>): string {
  const ids = plan.covered.filter((entry) => sameWords(entry.keyword) === sameWords(keyword)).flatMap((entry) => entry.itemIds);
  const kinds = [...new Set(ids)].map((id) => `${byId.get(id)?.kind ?? "item"} ${id}`);
  return kinds.join(", ");
}

// ---------------------------------------------------------------------------------------------
// What is printed
// ---------------------------------------------------------------------------------------------

// What a reader of the item sees: its line, its title and employer, and the tools named on it.
function printedTextOfItem(item: StoryItem): string {
  const { text, title, organization, tools } = item.data;
  return [text, title ?? "", organization ?? "", ...tools].join("\n");
}

// Everything the rendered page shows apart from the header: the lines the run wrote, plus the titles,
// employers and degrees that the template prints from the cited items.
function printedTextOfResume(body: ResumeBody, byId: ReadonlyMap<string, StoryItem>): string {
  const lines = writtenTextsOf(body).map((written) => written.text);
  const printedItems = [
    ...body.sections.experience.map((entry) => entry.src),
    ...body.sections.projects.map((entry) => entry.src),
    ...body.education.map((entry) => entry.src),
  ];
  for (const itemId of printedItems) {
    const item = byId.get(itemId);
    if (item !== undefined) lines.push(printedTextOfItem(item));
  }
  return lines.join("\n");
}

// The lines the run wrote, with where each one is.
function writtenTextsOf(body: ResumeBody): { path: string; text: string }[] {
  const texts: { path: string; text: string }[] = [];
  if (body.headline !== null) texts.push({ path: "headline", text: body.headline.text });
  if (body.summary !== undefined && body.summary !== null) texts.push({ path: "summary", text: body.summary.text });
  const sections = [
    ["sections.experience", body.sections.experience],
    ["sections.projects", body.sections.projects],
  ] as const;
  for (const [sectionPath, entries] of sections) {
    entries.forEach((entry, entryIndex) => {
      entry.bullets.forEach((bullet, bulletIndex) => {
        texts.push({ path: `${sectionPath}[${entryIndex}].bullets[${bulletIndex}]`, text: bullet.text });
      });
    });
  }
  body.skills.forEach((skill, index) => texts.push({ path: `skills[${index}]`, text: skill.text }));
  return texts;
}

function bulletIdsOf(body: ResumeBody): Set<string> {
  const ids = new Set<string>();
  for (const entry of [...body.sections.experience, ...body.sections.projects]) {
    for (const bullet of entry.bullets) ids.add(bullet.src);
  }
  return ids;
}

// "Distributed systems" and "distributed  Systems" are the same must-have.
function sameWords(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}
