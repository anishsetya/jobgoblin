// MCP tools for tailoring a resume: get_tailoring_context, record_tailoring_plan and submit_resume_draft
// (tailor runs). The plan comes first: a draft is refused until the run has read the whole posting and
// recorded what it will cover, what it can't, and which achievements fit best.
// Spec: ARCHITECTURE.md section 9.
import { z } from "zod";
import { ResumeBody, ResumeEntry, ResumeShortId, ResumeVersionId, SourcedText } from "../resume";
import { DraftNote } from "../draftReport";
import { ApplicationStatus } from "../status";
import { StoryItem } from "../story";
import { Answer } from "../submission";
import { KeywordCoverage, TailoringPlan, TailoringPlanContent } from "../tailoringPlan";
import { ApplicationRef } from "./applicationRef";

// get_tailoring_context: what a run needs to tailor one resume.
export const GetTailoringContextInput = z.object({
  applicationId: z.string(),
});
export type GetTailoringContextInput = z.infer<typeof GetTailoringContextInput>;

export const GetTailoringContextOutput = z.object({
  application: ApplicationRef,
  master: ResumeBody, // the default selection from Your story, to start from
  storyItems: z.array(StoryItem), // every confirmed item
  mustHaves: z.array(z.string()), // from the hunt's fit, read from the start of the posting only
  gaps: z.array(z.string()),
  bannedTerms: z.array(z.string()),
  jobSummary: z.string(),
  editNote: z.string().nullable(), // what the person asked to change, when this is a request edit
  answeredQuestions: z.array(Answer), // questions the run asked earlier and the person has answered
  plan: TailoringPlan.nullable(), // the plan recorded earlier for this application, if any
  // The person's own layout bolds key phrases inside bullets: the run may mark them with SourcedText.emphasis.
  boldPhrases: z.boolean(),
});
export type GetTailoringContextOutput = z.infer<typeof GetTailoringContextOutput>;

// record_tailoring_plan: the run's reading of the whole posting, checked against Your story. When a check
// fails the reply is ok: false with every error at once. Recording again replaces the earlier plan.
export const RecordTailoringPlanInput = TailoringPlanContent.extend({
  applicationId: z.string(),
});
export type RecordTailoringPlanInput = z.infer<typeof RecordTailoringPlanInput>;

export const RecordTailoringPlanOutput = z.object({
  applicationId: z.string(),
  bestItemsRequired: z.array(z.string()), // achievement ids that every draft must show
  keywordsToShow: z.number().int().nonnegative(), // how many covered keywords a draft must show at least
  keywordsTotal: z.number().int().nonnegative(),
});
export type RecordTailoringPlanOutput = z.infer<typeof RecordTailoringPlanOutput>;

// submit_resume_draft: check and render a draft. When a check fails the reply is ok: false with
// every ResumeCheckError at once, so the run can fix them all in one go.
// The draft is sent flat, not as a nested ResumeBody: Haiku's first call was often malformed JSON (an extra closing
// brace in 2 KB of input) that Claude Code refused before the server saw it (#27). Two fewer levels of nesting, and
// skills and schools as ids (their text comes from Your story), make the input smaller and simpler to write.
// The server turns it into a ResumeBody (services/draftInput.ts).
export const SubmitResumeDraftInput = z.object({
  applicationId: z.string(),
  headline: SourcedText.nullable().describe("A headline item id and its text, or null."),
  summary: SourcedText.nullable().optional().describe("A summary item id and its text (it may be reworded for this job, with no new facts), or null."),
  experience: z.array(ResumeEntry).describe("Experience entries, newest first: each { src: experience id, bullets: [{ src: achievement id, text }] }."),
  projects: z.array(ResumeEntry).describe("Project entries: each { src: project id, bullets: [{ src: achievement id, text }] }."),
  skillIds: z.array(z.string()).describe("Skill item ids in the order to print. Each prints as its item's text."),
  educationIds: z.array(z.string()).describe("Education item ids, in the order to print."),
});
export type SubmitResumeDraftInput = z.infer<typeof SubmitResumeDraftInput>;

export const SubmitResumeDraftOutput = z.object({
  versionId: ResumeVersionId,
  shortId: ResumeShortId,
  status: ApplicationStatus, // Awaiting approval once the draft passes
  coverage: KeywordCoverage, // how many of the plan's covered keywords the resume shows
  pageFill: z.number().min(0).max(1), // how far down the page the resume reaches
  notes: z.array(DraftNote), // what Review will tell the person about this draft (it was still accepted)
});
export type SubmitResumeDraftOutput = z.infer<typeof SubmitResumeDraftOutput>;

// record_draft_review: what the reviewer pass found (#57), after the draft was revised and accepted. Findings left
// unresolved are shown on Review as notes; resolved ones are counted.
export const ReviewFindingKind = z.enum(["stretched-keyword", "stronger-unused", "weak-bullet", "lost-scale", "same-as-other", "other"]);
export type ReviewFindingKind = z.infer<typeof ReviewFindingKind>;

export const RecordDraftReviewInput = z.object({
  applicationId: z.string(),
  findings: z
    .array(
      z.object({
        kind: ReviewFindingKind,
        finding: z.string().min(1).max(500).describe("The reviewer's sentence, as it said it."),
        resolved: z.boolean().describe("true when your revision fixed it"),
      }),
    )
    .max(5),
});
export type RecordDraftReviewInput = z.infer<typeof RecordDraftReviewInput>;

export const RecordDraftReviewOutput = z.object({
  shownToPerson: z.number().int().nonnegative(), // unresolved findings now on Review
  resolved: z.number().int().nonnegative(),
});
export type RecordDraftReviewOutput = z.infer<typeof RecordDraftReviewOutput>;
