// The story interview (#54): a few short questions about each job and project, answered in setup or later from
// Profile. The answers are kept with the item; "Suggest lines" starts a story run that turns them into pending
// achievements and suggested edits (storyProposals.ts checks they say only what the person said).
// Routes: GET /api/story/interview, PUT /api/story/:id/interview, POST /api/story/interview/run.
// Tool: get_story_interview (story runs). Spec: ARCHITECTURE.md sections 9 and 11.
import {
  hasAnyAnswer,
  StoryInterviewAnswers,
  type GetStoryInterviewOutput,
  type Run,
  type StoryInterview,
  type StoryInterviewsResponse,
  type StoryItem,
} from "@jobgoblin/schemas";
import { getStoryItem, listStoryInterviews, listStoryItems, saveStoryInterview } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { announceProfileChange, saveChangesSoon } from "./changes";
import { queueRun } from "./runs";
import { invalid, notFound } from "./serviceError";

const NO_ANSWERS = StoryInterviewAnswers.parse({});

function isRole(item: StoryItem): boolean {
  return (item.kind === "experience" || item.kind === "project") && item.status !== "rejected";
}

// One interview for every job and project in Your story that is not dropped, answered or not.
export function listInterviews(ctx: ServerContext): StoryInterviewsResponse {
  const roles = listStoryItems(ctx.db).filter(isRole);
  const saved = new Map(listStoryInterviews(ctx.db, roles.map((role) => role.id)).map((interview) => [interview.itemId, interview]));
  const interviews: StoryInterview[] = roles.map((role) => saved.get(role.id) ?? { itemId: role.id, answers: NO_ANSWERS, updatedAt: null });
  return { interviews };
}

export function saveInterviewAnswers(ctx: ServerContext, itemId: string, answers: StoryInterviewAnswers): StoryInterview {
  loadRoleOrFail(ctx, itemId);
  const updatedAt = ctx.now().toISOString();
  saveStoryInterview(ctx.db, { itemId, answers, updatedAt });
  announceProfileChange(ctx);
  saveChangesSoon(ctx);
  return { itemId, answers, updatedAt };
}

// "Suggest lines from my answers": one story run for the jobs and projects asked about.
export function startStoryRun(ctx: ServerContext, itemIds: readonly string[]): Run {
  const roleIds = [...new Set(itemIds)];
  for (const itemId of roleIds) loadRoleOrFail(ctx, itemId);
  const answered = listStoryInterviews(ctx.db, roleIds).filter((interview) => hasAnyAnswer(interview.answers));
  if (answered.length === 0) {
    throw invalid("no-answers", "There are no answers to suggest lines from yet.", "Answer at least one question, save, then try again.");
  }
  return queueRun(ctx, { kind: "story", applicationIds: [], input: { storyItemIds: answered.map((interview) => interview.itemId) } });
}

// What a story run reads: each of its jobs and projects with the lines already there and the person's answers.
export function getStoryInterviewForRun(ctx: ServerContext, run: Run): GetStoryInterviewOutput {
  const story = listStoryItems(ctx.db);
  const roleIds = run.input.storyItemIds ?? [];
  const answersById = new Map(listStoryInterviews(ctx.db, roleIds).map((interview) => [interview.itemId, interview.answers]));
  const roles = story
    .filter((item) => roleIds.includes(item.id) && isRole(item))
    .map((item) => ({
      item,
      achievements: story.filter((child) => child.parentId === item.id && child.status !== "rejected" && child.editOf == null),
      answers: answersById.get(item.id) ?? NO_ANSWERS,
    }));
  const skills = story.filter((item) => item.kind === "skill" && item.status !== "rejected").map((item) => item.data.text);
  return { roles, skills };
}

function loadRoleOrFail(ctx: ServerContext, itemId: string): StoryItem {
  const item = getStoryItem(ctx.db, itemId);
  if (item === null || !isRole(item)) throw notFound("job or project in Your story", "Reload Your story and try again.");
  return item;
}
