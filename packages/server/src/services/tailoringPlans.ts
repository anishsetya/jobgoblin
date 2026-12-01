// A tailor run records its tailoring plan (record_tailoring_plan) after reading the whole posting and
// before it drafts. The plan is checked against Your story and saved; every draft is then checked
// against it (resumeChecks.ts). All problems come back at once as values, so the run can fix them in one go.
// Truthfulness control: a plan cannot say the story covers something no confirmed item shows.
// Spec: ARCHITECTURE.md section 8.4 (tailoring plan).
import type { RecordTailoringPlanInput, RecordTailoringPlanOutput } from "@jobgoblin/schemas";
import { checkTailoringPlan, keywordsRequired, requiredBestItems } from "@jobgoblin/core";
import { listStoryItems, saveTailoringPlan } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { loadApplicationOrFail } from "./loaders";
import { failed, succeeded, type Outcome } from "./serviceError";

export function recordTailoringPlan(ctx: ServerContext, input: RecordTailoringPlanInput): Outcome<RecordTailoringPlanOutput> {
  const application = loadApplicationOrFail(ctx, input.applicationId);
  const { applicationId: _applicationId, ...content } = input;

  const errors = checkTailoringPlan(content, listStoryItems(ctx.db));
  if (errors.length > 0) return failed(errors);

  saveTailoringPlan(ctx.db, { ...content, applicationId: application.id, createdAt: ctx.now().toISOString() });
  return succeeded({
    applicationId: application.id,
    bestItemsRequired: requiredBestItems(content),
    keywordsToShow: keywordsRequired(content),
    keywordsTotal: new Set(content.covered.map((entry) => entry.keyword.toLowerCase())).size,
  });
}
