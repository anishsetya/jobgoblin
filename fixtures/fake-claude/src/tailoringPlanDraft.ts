// The tailoring plan the fake records before it drafts, and the small repairs it makes when the server
// refuses part of it. Real Claude reads the whole posting and judges; the fake takes the must-haves it is
// given, looks each one up in Your story with a plain word match, and ranks the draft's own bullets first.
// Spec: ARCHITECTURE.md sections 8.4 (tailoring plan) and 14 (tailor).
import type {
  GetTailoringContextOutput,
  RecordTailoringPlanInput,
  ResumeBody,
  StoryItem,
  ToolError,
} from "@jobgoblin/schemas";
import { mentionsTerm } from "./textMatching";

export type PlanContent = Omit<RecordTailoringPlanInput, "applicationId">;

const ANGLE = "Lead with the work that matches the posting's must-haves.";

export function buildHonestPlan(context: GetTailoringContextOutput, draft: ResumeBody): PlanContent {
  const mustHaves = mustHavesOf(context);
  const covered: PlanContent["covered"] = [];
  const gaps: string[] = [];

  for (const mustHave of mustHaves) {
    const showing = context.storyItems.filter((item) => mentionsTerm(printedText(item), mustHave)).map((item) => item.id);
    if (showing.length > 0) covered.push({ mustHave, keyword: mustHave, itemIds: showing });
    else gaps.push(mustHave);
  }
  return { mustHaves, covered, gaps, bestItemIds: rankBestItems(context, draft), angle: ANGLE };
}

// A plan needs at least one must-have. With none from the fit, the first skill stands in for one.
function mustHavesOf(context: GetTailoringContextOutput): string[] {
  if (context.mustHaves.length > 0) return [...context.mustHaves];
  const firstSkill = context.storyItems.find((item) => item.kind === "skill");
  return firstSkill === undefined ? ["software engineering"] : [firstSkill.data.text];
}

// The draft's bullets in order (they already lead with the must-haves), then any other confirmed achievement.
function rankBestItems(context: GetTailoringContextOutput, draft: ResumeBody): string[] {
  const onDraft = [...draft.sections.experience, ...draft.sections.projects].flatMap((entry) => entry.bullets.map((bullet) => bullet.src));
  const others = context.storyItems.filter((item) => item.kind === "achievement" && !onDraft.includes(item.id)).map((item) => item.id);
  return [...onDraft, ...others];
}

function printedText(item: StoryItem): string {
  return [item.data.text, item.data.title ?? "", item.data.organization ?? "", ...item.data.tools].join("\n");
}

// The server and the fake match words a little differently. A covered keyword the server can't find
// becomes a gap; a gap the server finds in an item becomes covered by that item.
const ITEM_ID_IN_MESSAGE = /your story item "([^"]+)"/;

export function repairPlan(plan: PlanContent, errors: ToolError[]): { plan: PlanContent; repairedCount: number } {
  const repaired = structuredClone(plan);
  let repairedCount = 0;

  for (const error of errors) {
    const index = Number(/\[(\d+)\]/.exec(error.path ?? "")?.[1] ?? Number.NaN);
    if (error.code === "plan-keyword" && plan.covered[index] !== undefined) {
      const mustHave = plan.covered[index].mustHave;
      repaired.covered = repaired.covered.filter((entry) => entry.mustHave !== mustHave);
      repaired.gaps.push(mustHave);
      repairedCount += 1;
    } else if (error.code === "plan-gap-in-story" && plan.gaps[index] !== undefined) {
      const gap = plan.gaps[index];
      const itemId = ITEM_ID_IN_MESSAGE.exec(error.message)?.[1];
      if (itemId === undefined) continue;
      repaired.gaps = repaired.gaps.filter((entry) => entry !== gap);
      repaired.covered.push({ mustHave: gap, keyword: gap, itemIds: [itemId] });
      repairedCount += 1;
    }
  }
  return { plan: repaired, repairedCount };
}

// A covered keyword must be readable on the page. When none of the items that show it is on the draft,
// the first one that can be added is: a skill goes on the skills list, an achievement under its entry.
export function addItemsForCoveredKeywords(
  draft: ResumeBody,
  plan: PlanContent,
  storyItems: readonly StoryItem[],
): ResumeBody {
  const result = structuredClone(draft);
  const byId = new Map(storyItems.map((item) => [item.id, item]));

  for (const entry of plan.covered) {
    if (entry.itemIds.some((itemId) => isOnDraft(result, itemId))) continue;
    for (const itemId of entry.itemIds) {
      const item = byId.get(itemId);
      if (item !== undefined && addToDraft(result, item)) break;
    }
  }
  return result;
}

function isOnDraft(draft: ResumeBody, itemId: string): boolean {
  const entries = [...draft.sections.experience, ...draft.sections.projects];
  return (
    entries.some((entry) => entry.src === itemId || entry.bullets.some((bullet) => bullet.src === itemId)) ||
    draft.skills.some((skill) => skill.src === itemId) ||
    draft.headline?.src === itemId
  );
}

function addToDraft(draft: ResumeBody, item: StoryItem): boolean {
  if (item.kind === "skill") {
    draft.skills.push({ src: item.id, text: item.data.text });
    return true;
  }
  if (item.kind !== "achievement") return false;
  const parent = [...draft.sections.experience, ...draft.sections.projects].find((entry) => entry.src === item.parentId);
  if (parent === undefined) return false;
  parent.bullets.push({ src: item.id, text: item.data.text });
  return true;
}
