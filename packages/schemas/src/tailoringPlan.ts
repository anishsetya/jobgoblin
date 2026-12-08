// A tailoring plan: what a tailor run decided after reading the whole job posting, before it drafts a
// resume. The must-haves in the posting's words, which of them Your story shows (and in which items),
// the real gaps, and the achievements that fit the job best. The server checks every claim against Your
// story (packages/core tailoringPlan.ts), and every draft is then checked against the plan.
// Spec: ARCHITECTURE.md section 8.4 (tailoring plan).
import { z } from "zod";

// The `.describe()` texts below are shown to the run in the tool's description, so they say what to write.
export const CoveredMustHave = z.object({
  mustHave: z.string().min(1).describe("The must-have, written exactly as in mustHaves."),
  keyword: z
    .string()
    .min(1)
    .describe(
      "The same thing as Your story spells it, word for word, so it can be found in the item's text " +
        '(for example "GoLang" when the posting says Go).',
    ),
  itemIds: z
    .array(z.string().min(1))
    .min(1)
    .describe("Ids of confirmed story items (achievements, skills, experiences or projects) whose text shows the keyword."),
});
export type CoveredMustHave = z.infer<typeof CoveredMustHave>;

export const TailoringPlanContent = z.object({
  mustHaves: z
    .array(z.string().min(1))
    .min(1)
    .describe("Every must-have skill, tool or duty in the whole posting, in the posting's words. Usually 5 to 12."),
  covered: z.array(CoveredMustHave).describe("The must-haves Your story shows, each with the items that show it."),
  gaps: z
    .array(z.string().min(1))
    .describe("The must-haves Your story does not show, written exactly as in mustHaves. Never cover these on the resume."),
  bestItemIds: z
    .array(z.string().min(1))
    .describe("Ids of the confirmed achievements that fit this job best, strongest first. Usually 4 to 8."),
  angle: z.string().min(1).describe("One line: what this resume should lead with for this job, and why."),
});
export type TailoringPlanContent = z.infer<typeof TailoringPlanContent>;

export const TailoringPlan = TailoringPlanContent.extend({
  applicationId: z.string(),
  createdAt: z.iso.datetime(),
});
export type TailoringPlan = z.infer<typeof TailoringPlan>;

// What a draft must meet, given its plan. Exported so the playbook, the server and its tests agree.
export const BEST_ITEMS_REQUIRED_ON_RESUME = 3; // the plan's top achievements that must be on the resume
export const MIN_KEYWORD_COVERAGE = 0.75; // the share of covered keywords that must be readable on the resume

// The ways a plan can be refused, each with a message the run can act on:
//   plan-untraced        an id is not a confirmed story item, or not the kind that place needs
//   plan-keyword         a covered keyword is not in the text of any item it cites
//   plan-gap-in-story    a "gap" that Your story does show, so it belongs under covered
//   plan-unaccounted     a must-have that is neither covered nor a gap, or a covered or gap entry not in mustHaves
//   no-achievements      Your story has no confirmed achievements, so there is nothing to put in bullets
export const TailoringPlanErrorCode = z.enum([
  "plan-untraced",
  "plan-keyword",
  "plan-gap-in-story",
  "plan-unaccounted",
  "no-achievements",
]);
export type TailoringPlanErrorCode = z.infer<typeof TailoringPlanErrorCode>;

export const TailoringPlanError = z.object({
  code: TailoringPlanErrorCode,
  path: z.string(), // for example "covered[2].itemIds[0]"
  message: z.string(),
});
export type TailoringPlanError = z.infer<typeof TailoringPlanError>;

// How many of the plan's covered keywords a resume shows. Returned with every accepted draft.
export const KeywordCoverage = z.object({
  shown: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  missing: z.array(z.string()), // covered keywords that are not on this resume
});
export type KeywordCoverage = z.infer<typeof KeywordCoverage>;
