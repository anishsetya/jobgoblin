// Your story: everything the person has confirmed about themselves (experiences, projects,
// achievements, skills, headlines). A resume is only a selection from it, so truthfulness starts here.
// Spec: "Data model and storage" (story_items) and "Resume pipeline". ARCHITECTURE.md section 5.2.
import { z } from "zod";

export const StoryItemKind = z.enum([
  "experience",
  "project",
  "education",
  "achievement",
  "skill",
  "headline",
  "summary", // the short paragraph some resumes have under the name; printed in its own section
]);
export type StoryItemKind = z.infer<typeof StoryItemKind>;

// Nothing reaches a resume until the person confirms it, so a run can only ever propose "pending" items.
export const StoryItemStatus = z.enum(["pending", "confirmed", "rejected"]);
export type StoryItemStatus = z.infer<typeof StoryItemStatus>;

// Dates are "YYYY-MM" or "YYYY" (end dates may also be "Present"). One format keeps the truth trace's
// date comparison exact: it never has to guess that "Jun 2024" and "2024-06" are the same month.
const StartDate = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, "Write dates as YYYY-MM or YYYY.");
const EndDate = z
  .string()
  .regex(/^(\d{4}(-(0[1-9]|1[0-2]))?|Present)$/, "Write dates as YYYY-MM, YYYY or Present.");

export const StoryItemData = z.object({
  text: z.string().min(1), // the bullet, headline, skill name, or a one-line summary
  title: z.string().optional(), // job title, project name, degree
  organization: z.string().optional(), // company, school
  location: z.string().optional(),
  startDate: StartDate.optional(),
  endDate: EndDate.optional(),
  tools: z.array(z.string()).default([]),
  numbers: z.array(z.string()).default([]), // "40%", "$2M", "500"
  // Skills only: the group the person's resume puts the skill in ("Languages", "Cloud"), so the resume can
  // print one line per group. Setup reads it from the uploaded resume; it is never a fact a resume checks.
  category: z.string().optional(),
});
export type StoryItemData = z.infer<typeof StoryItemData>;

// Achievements point at their experience or project with parentId. Skills and headlines have no parent.
export const StoryItem = z.object({
  id: z.string(),
  kind: StoryItemKind,
  parentId: z.string().nullable(),
  status: StoryItemStatus,
  data: StoryItemData,
  keywords: z.array(z.string()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  // A run's note for the person, shown on Your story: "This describes the company, not your work" (#54).
  note: z.string().nullable().optional(),
  // A pending suggested change to an existing item (a story run enriching a thin line). Confirming it rewrites
  // that item with this one's data; the suggestion itself then goes away.
  editOf: z.string().nullable().optional(),
});
export type StoryItem = z.infer<typeof StoryItem>;

// Why a waiting item needs a look before the person confirms the page (#86):
//   noted     a run or the server left a note on it, such as "This describes the company, not your work"
//   no-dates  a job with neither a start nor an end date
//   reworded  not word for word what the resume says; `closestLine` is the resume's own line, when one is close
export const StoryCheckReason = z.enum(["noted", "no-dates", "reworded"]);
export type StoryCheckReason = z.infer<typeof StoryCheckReason>;

// One line of GET /api/story/checks.
export const StoryCheck = z.object({ itemId: z.string(), reason: StoryCheckReason, closestLine: z.string().nullable() });
export type StoryCheck = z.infer<typeof StoryCheck>;

// What a setup run sends to propose_story_items: a StoryItem without the fields the server assigns
// (id, parentId, status, timestamps). The run cannot know ids yet, so it nests an achievement under its
// experience with labels instead: give the experience a tempId and the achievement that same tempId as
// its parentTempId, in the same call. The server turns the labels into real ids.
// A story run (#54) adds to items that already exist: an achievement under an existing experience or project
// names it with parentId, and a better version of an existing line names that line with editOf.
// Proposals are lenient, because they come from a model: keywords and parentTempId may be left out.
export const ProposedStoryItem = StoryItem.omit({
  id: true,
  parentId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  note: true,
  editOf: true,
}).extend({
  tempId: z
    .string()
    .min(1)
    .describe("A label of your choice, so other items in this call can name this one as their parent."),
  parentTempId: z
    .string()
    .nullable()
    .default(null)
    .describe("tempId of the experience or project this achievement belongs to, or null."),
  parentId: z
    .string()
    .nullable()
    .default(null)
    .describe("Id of an experience or project already in Your story that this achievement belongs to, or null."),
  editOf: z
    .string()
    .nullable()
    .default(null)
    .describe("Id of an existing item this one is a better version of (same facts plus what the person told you), or null."),
  note: z
    .string()
    .nullable()
    .default(null)
    .describe("A short note for the person, such as why a line looks weak, or null."),
  keywords: z.array(z.string()).default([]),
});
export type ProposedStoryItem = z.infer<typeof ProposedStoryItem>;

// The documents the person uploads in setup, which Your story is filled from.
export const UploadKind = z.enum(["resume", "linkedin"]);
export type UploadKind = z.infer<typeof UploadKind>;
