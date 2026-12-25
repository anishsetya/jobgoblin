// The master resume as the person shapes it: the default one-page resume that tailoring starts from and that
// Review compares against. Code ranks Your story and fills one page (packages/core masterResume.ts); the person
// can pin a line so it always stays, hide a line so no resume uses it, and put lines of one entry in their own
// order. Preferences only ever choose among confirmed items, never add text, so the truth trace is unchanged.
// Spec: ARCHITECTURE.md sections 6 (buildMasterResume) and 11 (/api/master-resume). Epic #58, #55.
import { z } from "zod";
import { ResumeBody, ResumeHeader } from "./resume";
import { StoryItem } from "./story";

// Ordering keys: an experience or project id orders its achievements; these two order the lists that have no parent.
export const MASTER_ORDER_SKILLS = "skills";
export const MASTER_ORDER_PROJECTS = "projects";

export const MasterPreferences = z.object({
  pinned: z.array(z.string().min(1)).default([]), // achievement, skill or project ids that always stay on the master
  hidden: z.array(z.string().min(1)).default([]), // achievement, skill, project or headline ids no resume uses
  // The person's order within one list: an experience or project id (its achievements), "skills" or "projects".
  // Ids listed come first in that order; the rest follow in ranked order.
  order: z.record(z.string(), z.array(z.string().min(1))).default({}),
});
export type MasterPreferences = z.infer<typeof MasterPreferences>;

// GET /api/master-resume and PUT /api/master-resume/preferences.
export const MasterResumeResponse = z.object({
  body: ResumeBody, // the master as it prints
  header: ResumeHeader, // for the preview, built from the contact section
  storyItems: z.array(StoryItem), // every confirmed item, so lines left off or hidden can be shown and brought back
  preferences: MasterPreferences,
  pageFill: z.number().min(0).max(1).nullable(), // how far down the page the master reaches; null with no folder yet
  pages: z.number().int().nonnegative().nullable(),
});
export type MasterResumeResponse = z.infer<typeof MasterResumeResponse>;
