// Everything the Review, Open application and Application screens need about one application, in one
// response: the job, the fit, the resume and how it differs from the master, the data sheet and its hash,
// the approval, the answers and where they stand, the history, and which buttons are allowed.
// The data sheet is rebuilt from the profile on every request, so what the person sees is what Approve will check.
// Spec: ARCHITECTURE.md section 5.9 (ApplicationDetail) and 8.5.
import type { Answer, ApplicationDetail, DataSheet, ResumeBody, ResumeHeaderGap, TailorRunNote } from "@jobgoblin/schemas";
import { allowedMoves, diffAgainstMaster, fillPlaceholders, showsSoftwareWork } from "@jobgoblin/core";
import {
  findLatestRunTaskOfKind,
  getDraftReport,
  getFit,
  getLatestApproval,
  getProfileSection,
  getRun,
  getSubmissionForApplication,
  listAnswers,
  listApplicationResumes,
  listHistoryEvents,
  listQuestionsForApplication,
  listStoryItemsByIds,
  listStoryItemsByStatus,
} from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { computeActions } from "./applicationActions";
import { answersStateOf } from "./answersState";
import { listAskResults } from "./askRuns";
import { resolveCurrentResume } from "./currentResume";
import { buildCurrentDataSheet } from "./dataSheets";
import { loadApplicationOrFail, loadJobOfApplication } from "./loaders";
import { findUntracedLines } from "./resumeTrace";
import { currentStoryVersion, isResumeOutOfDate } from "./storyState";
import { REMAKE_NOTE } from "./tailoring";
import { readMasterBody } from "./tailoringContext";

export function getApplicationDetail(ctx: ServerContext, applicationId: string): ApplicationDetail {
  const application = loadApplicationOrFail(ctx, applicationId);
  const job = loadJobOfApplication(ctx, application);
  const fit = getFit(ctx.db, applicationId);
  const history = listHistoryEvents(ctx.db, applicationId);
  const approval = getLatestApproval(ctx.db, applicationId);
  const current = resolveCurrentResume(ctx, application);
  const sheet = current === null ? null : buildCurrentDataSheet(ctx, application, job, current.versionId);
  const answers = listAnswers(ctx.db, applicationId);
  const untracedLines = current === null ? [] : findUntracedLines(ctx, current.stored.body);
  const master = readMasterBody(ctx);
  // The diff names lines the resume left out, so the master's items are sent too, or Review could only say
  // "a line from your story" instead of the line itself.
  const shownItemIds = [
    ...citedItemIds(current?.stored.body ?? null),
    ...citedItemIds(master),
    ...(fit?.matchedItemIds ?? []),
  ];

  return {
    application,
    job,
    fit,
    resume: current?.stored ?? null,
    resumeHeader: current?.header ?? null,
    versions: listApplicationResumes(ctx.db, applicationId),
    diff: current === null ? null : diffAgainstMaster(current.stored.body, master),
    storyItems: listStoryItemsByIds(ctx.db, shownItemIds),
    untracedLines,
    draftReport: current === null ? null : getDraftReport(ctx.db, applicationId, current.versionId),
    resumeOutOfDate: isResumeOutOfDate(ctx, application, currentStoryVersion(ctx)),
    headerGaps: current === null ? [] : findHeaderGaps(ctx, current.stored.body),
    tailorNote: tailorNoteOf(ctx, applicationId),
    dataSheet: sheet?.dataSheet ?? null,
    dataSheetHash: sheet?.hash ?? null,
    approval,
    answers: answersWithRealValues(answers, approval?.dataSheet ?? sheet?.dataSheet ?? null),
    answersState: answersStateOf(ctx, { applicationId, job, approval, answers }),
    submission: getSubmissionForApplication(ctx.db, applicationId),
    questions: listQuestionsForApplication(ctx.db, applicationId),
    history,
    askResults: listAskResults(ctx, applicationId),
    allowedStatusMoves: allowedMoves(application.status, "person", "status"),
    actions: computeActions(ctx, application, history, { resumeTraces: untracedLines.length === 0 }),
  };
}

// The ids of every story item the resume cites: the headline, the summary, each entry, each bullet, skills and schools.
function citedItemIds(body: ResumeBody | null): string[] {
  if (body === null) return [];
  const ids: string[] = [];
  if (body.headline !== null) ids.push(body.headline.src);
  if (body.summary !== undefined && body.summary !== null) ids.push(body.summary.src);
  for (const entry of [...body.sections.experience, ...body.sections.projects]) {
    ids.push(entry.src, ...entry.bullets.map((bullet) => bullet.src));
  }
  ids.push(...body.skills.map((skill) => skill.src), ...body.education.map((school) => school.src));
  return ids;
}

// The note of the latest tailor task that finished this resume, with the person's request when it was an edit.
// The run's note used to be stored but never shown, so a partly met edit looked fully done (#32).
function tailorNoteOf(ctx: ServerContext, applicationId: string): TailorRunNote | null {
  const latest = findLatestRunTaskOfKind(ctx.db, applicationId, "tailor");
  if (latest === null || latest.task.state !== "done") return null;
  const run = getRun(ctx.db, latest.task.runId);
  const note = latest.task.note?.trim() ?? "";
  const editNote = run?.input.editNote ?? null;
  if (note === "" && editNote === null) return null;
  const request = editNote === null ? null : editNote === REMAKE_NOTE ? "remake" : "edit";
  return { note: note === "" ? null : note, request, editNote: request === "edit" ? editNote : null, endedAt: run?.endedAt ?? null };
}

// What the header would print but can't: an empty location or link in Form answers, or no headline at all.
// A placeholder value ("TODO") counts as empty. A missing GitHub link matters only to someone who works in software.
function findHeaderGaps(ctx: ServerContext, body: ResumeBody): ResumeHeaderGap[] {
  const contact = getProfileSection(ctx.db, "contact");
  const isEmpty = (value: string | undefined): boolean => value === undefined || value.trim() === "" || value === "TODO";
  const confirmed = listStoryItemsByStatus(ctx.db, "confirmed");
  const gaps: ResumeHeaderGap[] = [];
  if (isEmpty(contact.location)) gaps.push("location");
  if (isEmpty(contact.linkedin)) gaps.push("linkedin");
  if (isEmpty(contact.github) && showsSoftwareWork(confirmed)) gaps.push("github");
  const hasHeadlineItem = confirmed.some((item) => item.kind === "headline");
  if (body.headline === null && !hasHeadlineItem) gaps.push("headline");
  return gaps;
}

// The answers are saved with {placeholders}; the person copies them into a form, so they see the real values.
function answersWithRealValues(answers: Answer[], dataSheet: DataSheet | null): Answer[] {
  if (dataSheet === null) return answers;
  return answers.map((answer) => ({ question: answer.question, answer: fillPlaceholders(answer.answer, dataSheet) }));
}
