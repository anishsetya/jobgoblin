// The "tailor" run, scripted. Claude would reorder and reword the master resume for one job.
// The fake only reorders (bullets that mention a must-have go first) and never writes new text.
//
// For every application in the run's queue (the loop is in taskQueue.ts):
//   1. next_task              the next application with no open question
//   2. get_tailoring_context  the master resume, the must-haves, and the edit note if the person asked for one
//   3. get_job                the whole posting (the fake reads it but plans from the must-haves it was given)
//   4. record_tailoring_plan  covered must-haves, gaps and best achievements; repaired once if the server refuses
//   5. submit_resume_draft    the draft; when the server refuses parts of it, drop those parts and submit once more,
//                             and if the page is then short, add the achievements the server names (a third try)
//   6. complete_task          done, failed or waiting
// With FAKE_CLAUDE_ASK_FIRST=1 the first application gets ask_person after step 2 and is completed as waiting.
// With FAKE_CLAUDE_INVENT_BULLET=1 the first draft carries two lies the server must refuse.
// With reviewDrafts in the run input, a reviewer finding is recorded after each accepted draft (#57).
// An edit note asking to add something Your story lacks is completed with a note saying it was not added (#32).
// With FAKE_CLAUDE_UNREADABLE_CALLS=<n>, n draft calls Claude Code would refuse as unreadable come first (#27).
// With FAKE_CLAUDE_REWORD=1 one bullet is reworded ("... that ..." becomes "..., which ...") with every fact kept.
// Spec: ARCHITECTURE.md section 14 (tailor).
import type { GetTailoringContextOutput, ResumeBody, ToolError } from "@jobgoblin/schemas";
import {
  addAchievementsNamedByPageShort,
  addPartsThatCannotBeTraced,
  asDraftInput,
  dropLastBulletOfFirstEntry,
  dropPartsNamedByErrors,
  putMustHavesFirst,
  rewordFirstBulletThatCan,
} from "../resumeDraft";
import type { RunScript, ScriptSession } from "../session";
import { addItemsForCoveredKeywords, buildHonestPlan, repairPlan, type PlanContent } from "../tailoringPlanDraft";
import { askPersonIfSwitchedOn, summariseTaskCounts, workThroughTasks } from "../taskQueue";
import type { TaskResult } from "../taskQueue";

export const runTailorScript: RunScript = async (session) => {
  const counts = await workThroughTasks(session, (applicationId, isFirstTask) =>
    tailorOneApplication(session, applicationId, isFirstTask),
  );
  return summariseTaskCounts(counts, "resumes tailored");
};

async function tailorOneApplication(
  session: ScriptSession,
  applicationId: string,
  isFirstTask: boolean,
): Promise<TaskResult> {
  const context = await session.callForData("get_tailoring_context", { applicationId });

  const hasAsked = await askPersonIfSwitchedOn(session, {
    applicationId,
    isFirstTask,
    answeredQuestions: context.answeredQuestions,
    question: `For ${context.application.company}, should I lead with your infrastructure work or your API work?`,
  });
  if (hasAsked) return { outcome: "waiting" };

  await readWholePosting(session, context.jobSummary);
  const reorderedDraft = buildHonestDraft(context, session.input.editNote, session.settings.rewordOneBullet);
  const plan = await recordPlan(session, applicationId, buildHonestPlan(context, reorderedDraft));
  if ("failure" in plan) return plan.failure;

  const honestDraft = addItemsForCoveredKeywords(reorderedDraft, plan.content, context.storyItems);
  const mustBeRefused = session.settings.inventBullet;
  const firstDraft = mustBeRefused ? addPartsThatCannotBeTraced(honestDraft) : honestDraft;
  const result = await submitDraft(session, applicationId, firstDraft, { mustBeRefused, plan: plan.content, storyItems: context.storyItems });
  if (result.outcome !== "done") return result;

  if (session.input.reviewDrafts === true) await recordAReviewerFinding(session, applicationId, plan.content);
  const unmet = describeUnmetEditRequest(session.input.editNote ?? context.editNote, context.storyItems);
  return unmet === null ? result : { outcome: "done", note: unmet };
}

// With the reviewer on (#57) a real run asks a Sonnet subagent for findings; the fake can't start one, so it
// records the finding a careful reader would most often give: the first covered keyword may be a stretch.
async function recordAReviewerFinding(session: ScriptSession, applicationId: string, plan: PlanContent): Promise<void> {
  const keyword = plan.covered[0]?.keyword ?? "the first must-have";
  await session.call("record_draft_review", {
    applicationId,
    findings: [{ kind: "stretched-keyword", finding: `Check that the line cited for "${keyword}" really shows it for this job.`, resolved: false }],
  });
}

// A request edit that asks to add something Your story does not have ("add my Rust experience") can only be partly
// met (#32). The run says so plainly, so Review can show what was not done.
const ADD_REQUEST = /\badd (?:my )?([A-Z][\w+#.]*)/;

function describeUnmetEditRequest(editNote: string | null | undefined, storyItems: GetTailoringContextOutput["storyItems"]): string | null {
  const wanted = ADD_REQUEST.exec(editNote ?? "")?.[1];
  if (wanted === undefined) return null;
  const inStory = storyItems.some((item) => [item.data.text, ...item.data.tools].some((text) => text.toLowerCase().includes(wanted.toLowerCase())));
  return inStory ? null : `${wanted} was not added: Your story has no ${wanted} item, so nothing could be cited for it.`;
}

// The job id is on the second line of the job summary: "Job id: greenhouse:acmecloud:1001".
const JOB_ID_LINE = /^Job id: (.+)$/m;

async function readWholePosting(session: ScriptSession, jobSummary: string): Promise<void> {
  const jobId = JOB_ID_LINE.exec(jobSummary)?.[1]?.trim();
  if (jobId !== undefined) await session.call("get_job", { jobId });
}

// Records the plan; when the server refuses parts, repairs exactly those and records once more.
async function recordPlan(
  session: ScriptSession,
  applicationId: string,
  plan: PlanContent,
): Promise<{ content: PlanContent } | { failure: TaskResult }> {
  const firstReply = await session.call("record_tailoring_plan", { applicationId, ...plan });
  if (firstReply.ok) return { content: plan };

  const repair = repairPlan(plan, firstReply.errors);
  if (repair.repairedCount === 0) return { failure: failedBecauseOf(firstReply.errors) };

  const secondReply = await session.call("record_tailoring_plan", { applicationId, ...repair.plan });
  if (secondReply.ok) return { content: repair.plan };
  return { failure: failedBecauseOf(secondReply.errors) };
}

// "Make it again" carries a note from the server (REMAKE_NOTE in the server's tailoring.ts), not a wish of the person's,
// so nothing is taken off the page for it.
const REMAKE_NOTE_START = /^Your story changed since this resume was made\./;

// The master resume with the must-have bullets first, and one bullet less when the person asked for an edit.
function buildHonestDraft(
  context: GetTailoringContextOutput,
  runEditNote: string | undefined,
  shouldReword: boolean,
): ResumeBody {
  // The context knows the note for this application; the run input has the note the run was started with.
  const editNote = context.editNote ?? runEditNote ?? null;

  const reordered = putMustHavesFirst(context.master, context.mustHaves);
  const draft = shouldReword ? rewordFirstBulletThatCan(reordered) : reordered;
  const isEditRequest = editNote !== null && !REMAKE_NOTE_START.test(editNote);
  return isEditRequest ? dropLastBulletOfFirstEntry(draft) : draft;
}

// Submits the draft. If the server refuses parts of it, drops exactly those parts and submits once more.
async function submitDraft(
  session: ScriptSession,
  applicationId: string,
  draft: ResumeBody,
  options: { mustBeRefused: boolean; plan: PlanContent; storyItems: GetTailoringContextOutput["storyItems"] },
): Promise<TaskResult> {
  // Haiku's first draft call was often unreadable JSON that Claude Code refused (#27); the fake can play that.
  for (let count = 0; count < session.settings.unreadableDraftCalls; count++) session.sendUnreadableCall("submit_resume_draft");
  const firstReply = await session.call("submit_resume_draft", asDraftInput(applicationId, draft));
  if (firstReply.ok) {
    if (options.mustBeRefused) {
      // The made-up parts were accepted: the truth trace is broken. Say so instead of passing quietly.
      throw new Error("The server accepted a draft with parts that are not in Your story.");
    }
    return { outcome: "done" };
  }

  const repair = dropPartsNamedByErrors(draft, firstReply.errors);
  if (repair.droppedCount === 0) return failedBecauseOf(firstReply.errors); // nothing to drop, so nothing to fix

  // A dropped bullet may have been one the plan said must lead. Real Claude would reword it; the fake
  // can't, so it records the plan again with only the best items that are still on the draft.
  const replanned = await recordPlan(session, applicationId, keepBestItemsOnDraft(options.plan, repair.body));
  if ("failure" in replanned) return replanned.failure;

  const secondReply = await session.call("submit_resume_draft", asDraftInput(applicationId, repair.body));
  if (secondReply.ok) return { outcome: "done" };

  // Dropping parts can leave the page short while Your story has more: add back what the server names.
  const refill = addAchievementsNamedByPageShort(repair.body, secondReply.errors, options.storyItems);
  if (refill.addedCount === 0) return failedBecauseOf(secondReply.errors);
  const thirdReply = await session.call("submit_resume_draft", asDraftInput(applicationId, refill.body));
  if (thirdReply.ok) return { outcome: "done" };
  return failedBecauseOf(thirdReply.errors);
}

function keepBestItemsOnDraft(plan: PlanContent, draft: ResumeBody): PlanContent {
  const onDraft = new Set([...draft.sections.experience, ...draft.sections.projects].flatMap((entry) => entry.bullets.map((bullet) => bullet.src)));
  return { ...plan, bestItemIds: plan.bestItemIds.filter((itemId) => onDraft.has(itemId)) };
}

function failedBecauseOf(errors: ToolError[]): TaskResult {
  const reasons = errors.map((error) => error.message).join(" ");
  return { outcome: "failed", note: `The server refused the draft. ${reasons}` };
}
