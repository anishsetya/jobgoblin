// A run proposes story items (propose_story_items). They are saved as "pending" and only the person can confirm
// them. A run cannot know ids yet, so it labels each item with a tempId and nests an achievement under its
// experience with parentTempId; this file turns the labels into real ids.
// A story run (#54) adds to what exists: achievements under the jobs and projects it was started for (parentId),
// better versions of their thin lines (editOf), and skills. Everything it proposes must trace to the person's
// answers, Your story or the uploaded resume (core interviewTruth.ts).
// A setup run that reads a resume again adds only what Your story does not hold yet (core knownStoryItem.ts).
// A line that describes the employer instead of the person's work gets a note for the person (core storyStrength.ts).
// Spec: ARCHITECTURE.md section 9 (propose_story_items).
import type { ProposedStoryItem, ProposeStoryItemsOutput, StoryItem, StoryItemKind } from "@jobgoblin/schemas";
import { describesEmployerNotWork, findKnownStoryItem, findUnsupportedInSuggestion, vocabularyFromStory } from "@jobgoblin/core";
import { getStoryItem, insertStoryItem, listLatestUploads, listStoryInterviews, listStoryItems, newId } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { announceProfileChange } from "./changes";
import { failed, succeeded, type Outcome } from "./serviceError";

const MAX_ITEMS_PER_CALL = 300;
const PARENT_KINDS: readonly StoryItemKind[] = ["experience", "project"];
const STORY_RUN_KINDS: readonly StoryItemKind[] = ["achievement", "skill"];

export const EMPLOYER_LINE_NOTE =
  "This describes your role, the company or a trait, not your work. Tell us what you did there (Tell us more), then edit this line or leave it out.";

// On every line a story run writes, so the person sees where it came from before they confirm it (#86).
export const FROM_ANSWERS_NOTE = "Claude wrote this from your answers.";

// Who is proposing: the setup run reads the resume; a story run reads the interview for these jobs and projects.
export type ProposalSource = { kind: "setup" } | { kind: "story"; roleIds: readonly string[] };

type Problem = { code: string; message: string; path: string };

export function proposeStoryItems(
  ctx: ServerContext,
  items: ProposedStoryItem[],
  source: ProposalSource = { kind: "setup" },
): Outcome<ProposeStoryItemsOutput> {
  const problems = [...findShapeProblems(ctx, items, source), ...(source.kind === "story" ? findUntracedSuggestions(ctx, items, source.roleIds) : [])];
  if (problems.length > 0) return failed(problems);

  const { idByTempId, isNew } = source.kind === "setup" ? matchWithYourStory(ctx, items) : allNew(items);
  const now = ctx.now().toISOString();

  const created = ctx.db.transaction(() => {
    const result: ProposeStoryItemsOutput["created"] = [];
    // Parents first, because parent_id is a foreign key.
    for (const item of parentsFirst(items)) {
      const id = idByTempId.get(item.tempId);
      if (id === undefined) continue; // a line of a job the person left out
      result.push({ tempId: item.tempId, id });
      if (!isNew.has(item.tempId)) continue;
      const storyItem: StoryItem = {
        id,
        kind: item.kind,
        parentId: resolveParentId(ctx, item, idByTempId),
        status: "pending",
        data: item.data,
        keywords: item.keywords,
        createdAt: now,
        updatedAt: now,
        note: item.note ?? noteFor(item, source),
        editOf: item.editOf,
      };
      insertStoryItem(ctx.db, storyItem);
    }
    return result;
  });

  announceProfileChange(ctx);
  return succeeded({ created });
}

// The id each proposed item has or gets in Your story, and which of them are new. An item without an id is not added.
type MatchedProposals = { idByTempId: Map<string, string>; isNew: Set<string> };

function allNew(items: readonly ProposedStoryItem[]): MatchedProposals {
  return { idByTempId: new Map(items.map((item) => [item.tempId, newId()])), isNew: new Set(items.map((item) => item.tempId)) };
}

// Each item of Your story answers for one proposed item, so a resume that says something twice still does so once each.
function matchWithYourStory(ctx: ServerContext, items: readonly ProposedStoryItem[]): MatchedProposals {
  const unmatched = new Map(listStoryItems(ctx.db).map((item) => [item.id, item]));
  const leftOutIds = new Set([...unmatched.values()].filter((item) => item.status === "rejected").map((item) => item.id));
  const matched: MatchedProposals = { idByTempId: new Map(), isNew: new Set() };

  for (const item of parentsFirst(items)) {
    const parentId = item.parentTempId === null ? item.parentId : (matched.idByTempId.get(item.parentTempId) ?? null);
    const known = item.editOf === null ? findKnownStoryItem({ kind: item.kind, data: item.data, parentId }, [...unmatched.values()]) : null;
    if (known !== null) {
      matched.idByTempId.set(item.tempId, known.id);
      unmatched.delete(known.id);
    } else if (parentId === null || !leftOutIds.has(parentId)) {
      matched.idByTempId.set(item.tempId, newId());
      matched.isNew.add(item.tempId);
    }
  }
  return matched;
}

// An edit hangs where the item it improves hangs; a new achievement under its new or existing parent.
function resolveParentId(ctx: ServerContext, item: ProposedStoryItem, idByTempId: ReadonlyMap<string, string>): string | null {
  if (item.editOf !== null) return getStoryItem(ctx.db, item.editOf)?.parentId ?? null;
  if (item.parentTempId !== null) return idByTempId.get(item.parentTempId) ?? null;
  return item.parentId;
}

function noteFor(item: ProposedStoryItem, source: ProposalSource): string | null {
  if (item.kind === "achievement" && describesEmployerNotWork(item.data.text)) return EMPLOYER_LINE_NOTE;
  return source.kind === "story" ? FROM_ANSWERS_NOTE : null;
}

function parentsFirst(items: readonly ProposedStoryItem[]): ProposedStoryItem[] {
  const parents = items.filter((item) => item.parentTempId === null);
  const children = items.filter((item) => item.parentTempId !== null);
  return [...parents, ...children];
}

// ---------------------------------------------------------------------------------------------
// Shape: tempIds, parents and edits that make sense
// ---------------------------------------------------------------------------------------------

function findShapeProblems(ctx: ServerContext, items: readonly ProposedStoryItem[], source: ProposalSource): Problem[] {
  if (items.length > MAX_ITEMS_PER_CALL) {
    return [{ code: "too-many", path: "items", message: `Send at most ${MAX_ITEMS_PER_CALL} items in one call.` }];
  }
  const problems: Problem[] = [];
  const byTempId = new Map<string, ProposedStoryItem>();
  items.forEach((item, index) => {
    if (byTempId.has(item.tempId)) {
      problems.push({ code: "duplicate-temp-id", path: `items[${index}].tempId`, message: `The tempId "${item.tempId}" is used twice.` });
    }
    byTempId.set(item.tempId, item);
  });

  items.forEach((item, index) => {
    if (source.kind === "story" && !STORY_RUN_KINDS.includes(item.kind)) {
      problems.push({ code: "wrong-kind", path: `items[${index}].kind`, message: "A story run proposes achievements and skills only." });
      return;
    }
    if (item.editOf !== null) {
      problems.push(...editProblems(ctx, item, index, source));
      return;
    }
    problems.push(...parentProblems(ctx, item, index, byTempId, source));
  });
  return problems;
}

function parentProblems(
  ctx: ServerContext,
  item: ProposedStoryItem,
  index: number,
  byTempId: ReadonlyMap<string, ProposedStoryItem>,
  source: ProposalSource,
): Problem[] {
  const path = `items[${index}].parentTempId`;
  if (item.kind !== "achievement") {
    if (item.parentTempId === null && item.parentId === null) return [];
    return [{ code: "wrong-parent", path, message: `A ${item.kind} cannot have a parent. Set parentTempId and parentId to null.` }];
  }
  if (item.parentTempId !== null) {
    const parent = byTempId.get(item.parentTempId);
    if (source.kind === "setup" && parent !== undefined && PARENT_KINDS.includes(parent.kind)) return [];
  }
  if (item.parentId !== null && item.parentTempId === null) {
    const parent = getStoryItem(ctx.db, item.parentId);
    const isAllowed = source.kind === "setup" || source.roleIds.includes(item.parentId);
    if (parent !== null && parent.status !== "rejected" && PARENT_KINDS.includes(parent.kind) && isAllowed) return [];
  }
  const message =
    source.kind === "story"
      ? `An achievement needs parentId set to the id of one of the jobs or projects you were given (${source.roleIds.join(", ")}).`
      : "An achievement needs parentTempId set to the tempId of an experience or project in the same call.";
  return [{ code: "wrong-parent", path, message }];
}

function editProblems(ctx: ServerContext, item: ProposedStoryItem, index: number, source: ProposalSource): Problem[] {
  const path = `items[${index}].editOf`;
  const original = getStoryItem(ctx.db, item.editOf ?? "");
  if (original === null || original.status === "rejected" || original.editOf != null) {
    return [{ code: "wrong-edit", path, message: `"${item.editOf}" is not an item in Your story that can be improved.` }];
  }
  if (original.kind !== item.kind) {
    return [{ code: "wrong-edit", path, message: `"${item.editOf}" is a ${original.kind}; an edit keeps its kind.` }];
  }
  const isAllowed = source.kind === "setup" || (original.parentId !== null && source.roleIds.includes(original.parentId));
  return isAllowed ? [] : [{ code: "wrong-edit", path, message: "Only lines of the jobs and projects you were given can be improved." }];
}

// ---------------------------------------------------------------------------------------------
// Truth: a story run's suggestions say only what the person said (#54)
// ---------------------------------------------------------------------------------------------

function findUntracedSuggestions(ctx: ServerContext, items: readonly ProposedStoryItem[], roleIds: readonly string[]): Problem[] {
  const story = listStoryItems(ctx.db);
  const vocabulary = vocabularyFromStory(story);
  const resumeTexts = listLatestUploads(ctx.db).map((upload) => upload.redactedText);
  const answersByRole = new Map(listStoryInterviews(ctx.db, roleIds).map((interview) => [interview.itemId, Object.values(interview.answers)]));
  const roleTexts = (roleId: string): string[] => [
    ...(answersByRole.get(roleId) ?? []),
    ...story.filter((item) => item.status !== "rejected" && (item.id === roleId || item.parentId === roleId)).flatMap(textsOf),
    ...resumeTexts,
  ];

  const allAnswers = [...answersByRole.values()].flat();
  const problems: Problem[] = [];
  items.forEach((item, index) => {
    const original = item.editOf === null ? null : getStoryItem(ctx.db, item.editOf);
    const roleId = original !== null ? original.parentId : item.parentId;
    const facts = roleId === null ? [...allAnswers, ...story.flatMap(textsOf), ...resumeTexts] : roleTexts(roleId);
    // The person's own words decide how strong the verb is: their answers, and for an edit the line itself.
    const verbs = [...(roleId === null ? allAnswers : (answersByRole.get(roleId) ?? [])), ...(original === null ? [] : [original.data.text])];
    for (const message of findUnsupportedInSuggestion(item.data, { facts, verbs }, vocabulary)) {
      problems.push({ code: "not-said", path: `items[${index}].data`, message });
    }
  });
  return problems;
}
function textsOf(item: StoryItem): string[] {
  const { text, title, organization, tools, numbers } = item.data;
  return [text, title ?? "", organization ?? "", tools.join(", "), numbers.join(", ")];
}
