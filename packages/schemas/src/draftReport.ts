// What the server noticed about a resume draft it accepted: which version of Your story it was made from (so
// Review can say when the story changed since), how full the printed page is, and notes for the person that
// did not stop the draft (a page left short because Your story is short, a number a kept line dropped, what a
// reviewer said). One report per application and resume version.
// Spec: ARCHITECTURE.md sections 8.4 and 12 (Review). Epic #58: #51, #56, #57.
import { z } from "zod";

// The kinds of note a draft can carry. Notes never stop a draft; they are shown on Review.
//   short-page     the page is well short of full and Your story has nothing more to add (#56)
//   lost-detail    a line kept on the page dropped a number or scale its story item has (#57)
//   review         a finding from the reviewer pass that the tailor run did not resolve (#57)
export const DraftNoteCode = z.enum(["short-page", "lost-detail", "review"]);
export type DraftNoteCode = z.infer<typeof DraftNoteCode>;

export const DraftNote = z.object({
  code: DraftNoteCode,
  message: z.string(), // plain words for the person, shown as they are
  path: z.string().nullable(), // the line it is about, such as "sections.experience[0].bullets[1]", or null
});
export type DraftNote = z.infer<typeof DraftNote>;

export const DraftReport = z.object({
  applicationId: z.string(),
  versionId: z.string(),
  storyVersion: z.string(), // core storyVersionOf: a fingerprint of the confirmed items the draft could use
  pageFill: z.number().min(0).max(1).nullable(), // how far down the printed page the content reaches, 0 to 1
  notes: z.array(DraftNote),
  createdAt: z.iso.datetime(),
});
export type DraftReport = z.infer<typeof DraftReport>;

// What Today says about Your story, worked out by the server so the screen never guesses.
export const StorySummary = z.object({
  waiting: z.number().int().nonnegative(), // items still waiting for the person's decision
  confirmedAchievements: z.number().int().nonnegative(), // zero means no resume can have a bullet, so none is made
  outOfDateResumes: z.number().int().nonnegative(), // resumes awaiting approval made before the last story change
});
export type StorySummary = z.infer<typeof StorySummary>;

// POST /api/story/confirm and /api/story/reject: several items of Your story in one go.
export const StoryItemIdsRequest = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
});
export type StoryItemIdsRequest = z.infer<typeof StoryItemIdsRequest>;

// POST /api/story/restore: bring left-out items back, each with the status it had (Undo) or as waiting (Bring back).
export const RestoreStoryItemsRequest = z.object({
  items: z.array(z.object({ id: z.string().min(1), status: z.enum(["pending", "confirmed"]) })).min(1).max(500),
});
export type RestoreStoryItemsRequest = z.infer<typeof RestoreStoryItemsRequest>;

// POST /api/resumes/remake: make resumes again from Your story as it is now. With no ids, every resume
// awaiting approval that was made before Your story or the resume rules last changed. An approved one needs its id.
export const RemakeResumesRequest = z.object({
  applicationIds: z.array(z.string().min(1)).optional(),
});
export type RemakeResumesRequest = z.infer<typeof RemakeResumesRequest>;

export const RemakeResumesResponse = z.object({
  runId: z.string().nullable(), // the tailor run that makes them; null when there was nothing to remake
  count: z.number().int().nonnegative(),
});
export type RemakeResumesResponse = z.infer<typeof RemakeResumesResponse>;
