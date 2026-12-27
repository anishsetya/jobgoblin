// What Your story means for resumes right now: whether any achievement is confirmed (with none, every resume
// would be job titles and skills only, so no tailor run is started), which resumes were made before the last
// change to Your story, and the summary Today shows.
// Epic #58, root causes 1 and 2 (#51): empty resumes reached approval, and stale ones stayed as they were.
// Spec: ARCHITECTURE.md sections 8.3 and 8.4.
import type { Application, StorySummary } from "@jobgoblin/schemas";
import { storyVersionOf } from "@jobgoblin/core";
import { getDraftReport, listApplicationsByStatus, listStoryItems } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { conflict } from "./serviceError";

export function countConfirmedAchievements(ctx: ServerContext): number {
  return listStoryItems(ctx.db).filter((item) => item.kind === "achievement" && item.status === "confirmed").length;
}

// Tailoring with no confirmed achievement makes a resume with no bullets, so it is refused before a run starts.
// The person is told once, here, instead of once per job after a run has used their plan.
export function refuseWithoutConfirmedAchievements(ctx: ServerContext): void {
  if (countConfirmedAchievements(ctx) > 0) return;
  throw conflict(
    "no-achievements",
    "None of your achievements is confirmed yet, so a resume would show only job titles and skills.",
    "Confirm your achievements in Profile, Your story, then try again.",
  );
}

export function currentStoryVersion(ctx: ServerContext): string {
  return storyVersionOf(listStoryItems(ctx.db));
}

// A resume is out of date when Your story's confirmed items, or the rules resumes are made by, changed after it was
// made (core storyVersion.ts). An approved one counts too until it is sent: it is the file the person is about to use.
// Drafts made before reports existed have no fingerprint, so nothing can be said about them and they count as current.
const NOT_SENT_YET: readonly Application["status"][] = ["Awaiting approval", "Approved"];

export function isResumeOutOfDate(ctx: ServerContext, application: Application, storyVersion: string): boolean {
  if (!NOT_SENT_YET.includes(application.status) || application.resumeVersion === null) return false;
  const report = getDraftReport(ctx.db, application.id, application.resumeVersion);
  return report !== null && report.storyVersion !== storyVersion;
}

// The ones "Make them again" may take in one go. Approved ones are left out: taking an approval back is a decision
// the person makes for one application at a time.
export function listOutOfDateApplications(ctx: ServerContext): Application[] {
  const storyVersion = currentStoryVersion(ctx);
  return listApplicationsByStatus(ctx.db, ["Awaiting approval"]).filter((application) =>
    isResumeOutOfDate(ctx, application, storyVersion),
  );
}

export function getStorySummary(ctx: ServerContext): StorySummary {
  const items = listStoryItems(ctx.db);
  return {
    waiting: items.filter((item) => item.status === "pending").length,
    confirmedAchievements: items.filter((item) => item.kind === "achievement" && item.status === "confirmed").length,
    outOfDateResumes: listOutOfDateApplications(ctx).length,
  };
}
