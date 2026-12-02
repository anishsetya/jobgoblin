// The three tools of a tailor run: get_tailoring_context (what to build from), record_tailoring_plan (the
// run's reading of the whole posting, checked against Your story) and submit_resume_draft (check, render
// and save the draft). A plan or draft that fails a check comes back as ok:false with every error at once.
// All three are limited to the applications in the run's own queue.
// Spec: ARCHITECTURE.md sections 8.4 and 9 (get_tailoring_context, record_tailoring_plan, submit_resume_draft).
import {
  GetTailoringContextInput,
  GetTailoringContextOutput,
  RecordDraftReviewInput,
  RecordDraftReviewOutput,
  RecordTailoringPlanInput,
  RecordTailoringPlanOutput,
  SubmitResumeDraftInput,
  SubmitResumeDraftOutput,
} from "@jobgoblin/schemas";
import { listStoryItems } from "@jobgoblin/storage";
import { draftInputPath, resumeBodyFromDraftInput } from "../../services/draftInput";
import { submitResumeDraft } from "../../services/resumes";
import { getTailoringContext } from "../../services/tailoringContext";
import { recordDraftReview } from "../../services/draftReview";
import { recordTailoringPlan } from "../../services/tailoringPlans";
import { defineTool } from "./defineTool";
import { assertRunMayUseApplication, replyFromOutcome, succeededWith } from "./toolHelpers";

export const getTailoringContextTool = defineTool({
  name: "get_tailoring_context",
  description:
    "Read what you need to tailor one resume: the default resume to start from, every confirmed Your story item, the hunt's must-haves and gaps, the banned terms, a job summary, the person's edit note, earlier answers and any plan recorded before.",
  input: GetTailoringContextInput,
  output: GetTailoringContextOutput,
  readOnly: true,
  handle: (call, input) => {
    assertRunMayUseApplication(call, input.applicationId);
    const context = getTailoringContext(call.ctx, { runId: call.run.id, applicationId: input.applicationId });
    return succeededWith(context, "Read the whole posting with get_job, then call record_tailoring_plan.");
  },
});

export const recordTailoringPlanTool = defineTool({
  name: "record_tailoring_plan",
  description:
    "Record your tailoring plan for one application after reading the whole posting: every must-have, which ones Your story covers (with the item ids whose text shows each keyword), the real gaps, and the best achievements for this job, strongest first. It is checked against Your story; every draft is then checked against it. Recording again replaces the plan.",
  input: RecordTailoringPlanInput,
  output: RecordTailoringPlanOutput,
  readOnly: false,
  handle: (call, input) => {
    assertRunMayUseApplication(call, input.applicationId);
    const outcome = recordTailoringPlan(call.ctx, input);
    return replyFromOutcome(
      outcome,
      "Draft the resume to this plan, then call submit_resume_draft.",
      "Fix every error in one go and call record_tailoring_plan again (at most 3 times in all). If an error says not to draft, follow it.",
    );
  },
});

export const submitResumeDraftTool = defineTool({
  name: "submit_resume_draft",
  description:
    "Submit a resume draft for one application. It is checked against Your story, your tailoring plan (best achievements shown, enough covered keywords, no gap claimed), the banned terms, the one-page limit, and that the page is nearly full while Your story has achievements left to add. If it fails, every error comes back at once with its path.",
  input: SubmitResumeDraftInput,
  output: SubmitResumeDraftOutput,
  readOnly: false,
  handle: async (call, input) => {
    assertRunMayUseApplication(call, input.applicationId);
    const body = resumeBodyFromDraftInput(input, listStoryItems(call.ctx.db));
    // The run holds this application (checked above), so a draft it already saved may be revised once more.
    const submitted = await submitResumeDraft(call.ctx, {
      applicationId: input.applicationId,
      body,
      editNote: call.run.input.editNote ?? null,
      isRunRevision: true,
    });
    const outcome = submitted.ok ? submitted : { ...submitted, errors: submitted.errors.map((error) => ({ ...error, path: draftInputPath(error.path) })) };
    return replyFromOutcome(
      outcome,
      "The draft is saved and waits for the person. If notes say a kept line dropped a detail, that is shown to the person; next time keep it. Call complete_task for this application with outcome done.",
      "Fix every error in one go and call submit_resume_draft again (at most 3 times in all). If it still fails, call complete_task with outcome failed and a short note.",
    );
  },
});

export const recordDraftReviewTool = defineTool({
  name: "record_draft_review",
  description:
    "After the reviewer pass and your one revision, record every finding the reviewer gave and whether your revision fixed it. Unresolved findings are shown to the person on Review.",
  input: RecordDraftReviewInput,
  output: RecordDraftReviewOutput,
  readOnly: false,
  handle: (call, input) => {
    assertRunMayUseApplication(call, input.applicationId);
    return replyFromOutcome(recordDraftReview(call.ctx, input), "Call complete_task for this application with outcome done.", "Fix the problem and call record_draft_review again once.");
  },
});
