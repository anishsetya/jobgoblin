// The checks a resume draft must pass before it can be reviewed: every part traces to Your story, no banned
// word appears, the draft meets its tailoring plan (best achievements shown, enough covered keywords, no
// gap claimed), and the per-company limit still holds. All errors come back at once, so a run can fix the
// whole draft in one go. (The one-page and banned-word-in-the-PDF checks need the rendered file and are in resumes.ts.)
// Truthfulness control: a resume is only a selection from what the person confirmed.
// Spec: ARCHITECTURE.md section 8.2 and 8.4 (steps 1 and 2).
import { z } from "zod";
import type { Application, Job, ResumeBody, ResumeCheckError, StoryItem } from "@jobgoblin/schemas";
import { checkDraftAgainstPlan, checkLimits, findBannedTerms, traceResume, type TextToCheck } from "@jobgoblin/core";
import { getMasterResume, getProfileSection, getSettings, getTailoringPlan, listLimitCandidates, listStoryItems } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { hiddenItemIds } from "./masterResume";

export function checkDraftContent(
  ctx: ServerContext,
  application: Application,
  job: Job,
  body: ResumeBody,
): ResumeCheckError[] {
  const storyItems = listStoryItems(ctx.db);
  const errors = [
    ...traceResume(body, storyItems),
    ...findBannedTerms(textsOf(body), getProfileSection(ctx.db, "rules").bannedTerms),
    ...checkAgainstTailoringPlan(ctx, application, body, storyItems),
    ...refuseHiddenLines(body, hiddenItemIds(ctx)),
    ...refuseMissingJobs(ctx, body, storyItems),
  ];

  // The backstop: tailoring was admitted within the limits, but they may have changed since.
  const settings = getSettings(ctx.db);
  const limitProblem = checkLimits({
    applicationId: application.id,
    company: application.company,
    dedupeKey: job.dedupeKey,
    others: listLimitCandidates(ctx.db, { company: application.company, dedupeKey: job.dedupeKey }),
    now: ctx.now(),
    maxOpenPerCompany: settings.maxOpenPerCompany,
    reapplyDays: settings.reapplyDays,
  });
  return limitProblem === null ? errors : [...errors, limitProblem];
}

// Every job on the main resume stays on each tailored resume, with at least one line: a job that disappears leaves
// a gap in the person's history that a reader notices. Lines are what tailoring drops, never jobs.
function refuseMissingJobs(ctx: ServerContext, body: ResumeBody, storyItems: readonly StoryItem[]): ResumeCheckError[] {
  const master = getMasterResume(ctx.db)?.body;
  if (master === undefined) return [];
  const onDraft = new Set(body.sections.experience.map((entry) => entry.src));
  const byId = new Map(storyItems.map((item) => [item.id, item]));
  const hidden = hiddenItemIds(ctx);
  // A master saved before a job was dropped or hidden may still list it; only jobs a resume may use count.
  const usable = (id: string): boolean => byId.get(id)?.status === "confirmed" && !hidden.has(id);
  return master.sections.experience
    .filter((entry) => usable(entry.src) && !onDraft.has(entry.src))
    .map((entry) => {
      const item = byId.get(entry.src);
      const name = item === undefined ? entry.src : [item.data.title, item.data.organization].filter((part) => part !== undefined && part !== "").join(", ") || item.data.text;
      return {
        code: "job-missing" as const,
        path: "sections.experience",
        message: `The resume leaves out "${name}" (${entry.src}). Every job on the main resume stays on each resume: add it back with at least its strongest line for this job, and shorten other lines if the page is full.`,
      };
    });
}

// A draft is made to a plan: without one the run has not read the whole posting yet.
function checkAgainstTailoringPlan(
  ctx: ServerContext,
  application: Application,
  body: ResumeBody,
  storyItems: readonly StoryItem[],
): ResumeCheckError[] {
  const plan = getTailoringPlan(ctx.db, application.id);
  if (plan === null) {
    const message = "No tailoring plan is recorded for this application. Read the whole posting with get_job, call record_tailoring_plan, then submit the draft again.";
    return [{ code: "no-plan", path: "plan", message }];
  }
  return checkDraftAgainstPlan(body, plan, storyItems);
}

// The person hid these lines in Main resume, so no resume may use them (#55).
function refuseHiddenLines(body: ResumeBody, hidden: ReadonlySet<string>): ResumeCheckError[] {
  if (hidden.size === 0) return [];
  return citedPartsOf(body)
    .filter((part) => hidden.has(part.src))
    .map((part) => ({
      code: "hidden",
      path: part.path,
      message: `The person hid "${part.src}" from their resumes. Leave it out, and choose another item.`,
    }));
}

// Every part of the resume that cites a story item, with where it is.
export function citedPartsOf(body: ResumeBody): { path: string; src: string }[] {
  const parts: { path: string; src: string }[] = [];
  if (body.headline !== null) parts.push({ path: "headline", src: body.headline.src });
  if (body.summary !== undefined && body.summary !== null) parts.push({ path: "summary", src: body.summary.src });
  const sections = [
    ["sections.experience", body.sections.experience],
    ["sections.projects", body.sections.projects],
  ] as const;
  for (const [sectionPath, entries] of sections) {
    entries.forEach((entry, entryIndex) => {
      parts.push({ path: `${sectionPath}[${entryIndex}]`, src: entry.src });
      entry.bullets.forEach((bullet, bulletIndex) => {
        parts.push({ path: `${sectionPath}[${entryIndex}].bullets[${bulletIndex}]`, src: bullet.src });
      });
    });
  }
  body.skills.forEach((skill, index) => parts.push({ path: `skills[${index}]`, src: skill.src }));
  return parts;
}

// Every piece of text on the resume with the place it is, in the form findBannedTerms reports.
export function textsOf(body: ResumeBody): TextToCheck[] {
  const texts: TextToCheck[] = [];
  if (body.headline !== null) texts.push({ path: "headline", text: body.headline.text });
  if (body.summary !== undefined && body.summary !== null) texts.push({ path: "summary", text: body.summary.text });

  const sections = [
    ["sections.experience", body.sections.experience],
    ["sections.projects", body.sections.projects],
  ] as const;
  for (const [sectionPath, entries] of sections) {
    entries.forEach((entry, entryIndex) => {
      entry.bullets.forEach((bullet, bulletIndex) => {
        texts.push({ path: `${sectionPath}[${entryIndex}].bullets[${bulletIndex}]`, text: bullet.text });
      });
    });
  }
  body.skills.forEach((skill, index) => texts.push({ path: `skills[${index}]`, text: skill.text }));
  return texts;
}

// A body that does not match the ResumeBody schema, as errors a run can act on.
export function schemaErrorsOf(error: z.ZodError): ResumeCheckError[] {
  return error.issues.map((issue) => ({
    code: "schema",
    path: pathText(issue.path),
    message: `The resume body is not in the expected shape here: ${issue.message}`,
  }));
}

// ["sections", "experience", 0, "bullets", 2] becomes "sections.experience[0].bullets[2]".
function pathText(path: readonly PropertyKey[]): string {
  let text = "";
  for (const part of path) {
    if (typeof part === "number") text += `[${part}]`;
    else text += text === "" ? String(part) : `.${String(part)}`;
  }
  return text === "" ? "body" : text;
}
