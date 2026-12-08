// What the reviewer pass found about an accepted draft (record_draft_review, #57). A tailor run with the reviewer
// on asks a second reader (a Sonnet subagent) for at most 5 findings, revises once, submits, then records each
// finding and whether the revision fixed it. Findings left unresolved become notes on the draft's report, so the
// person reads them on Review. The reviewer critiques only: its findings never change the resume by themselves.
// Spec: ARCHITECTURE.md section 8.4.
import type { DraftNote, RecordDraftReviewInput, RecordDraftReviewOutput } from "@jobgoblin/schemas";
import { addDraftNotes } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { announceApplication } from "./changes";
import { loadApplicationOrFail } from "./loaders";
import { failed, succeeded, type Outcome } from "./serviceError";

export function recordDraftReview(ctx: ServerContext, input: RecordDraftReviewInput): Outcome<RecordDraftReviewOutput> {
  const application = loadApplicationOrFail(ctx, input.applicationId);
  if (application.resumeVersion === null) {
    return failed([{ code: "no-draft", path: "applicationId", message: "There is no accepted draft for this application yet. Submit the draft first." }]);
  }

  const unresolved = input.findings.filter((finding) => !finding.resolved);
  const notes: DraftNote[] = unresolved.map((finding) => ({ code: "review", message: finding.finding, path: null }));
  const saved = addDraftNotes(ctx.db, application.id, application.resumeVersion, notes);
  if (!saved) {
    return failed([{ code: "no-draft", path: "applicationId", message: "The accepted draft has no report to add to. Submit the draft again." }]);
  }
  announceApplication(ctx, application.id);
  return succeeded({ shownToPerson: unresolved.length, resolved: input.findings.length - unresolved.length });
}
