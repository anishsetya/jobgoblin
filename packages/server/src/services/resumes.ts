// A run submits a resume draft (submit_resume_draft). The draft is checked against Your story, its tailoring
// plan, the banned words and the limits; rendered; read back to make sure it is exactly one page with no
// banned word in the printed text and full enough (#56); and only then saved, with the application moving to
// "Awaiting approval". A report keeps the Your story fingerprint, the page fill and notes for Review.
// The reply tells the run how many of the plan's covered keywords the resume shows.
// Every problem is returned at once as a value, so the run can fix the whole draft and submit again.
// Truthfulness control: nothing reaches the person's review unless it traces to what they confirmed.
// Spec: ARCHITECTURE.md section 8.4.
import {
  ResumeBody,
  type Application,
  type DraftNote,
  type KeywordCoverage,
  type ResumeCheckError,
  type ResumeHeader,
  type SubmitResumeDraftOutput,
} from "@jobgoblin/schemas";
import {
  describeLostDetail,
  findBannedTerms,
  findLostDetails,
  headerHash,
  measureKeywordCoverage,
  storyVersionOf,
} from "@jobgoblin/core";
import { readPdf } from "@jobgoblin/render";
import {
  getProfileSection,
  getTailoringPlan,
  insertApplicationResumeIfNew,
  insertResumeVersionIfNew,
  listHistoryEvents,
  listStoryItems,
  saveDraftReport,
  updateApplicationFields,
} from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { finishApplicationChange } from "./changes";
import { recordHistory } from "./history";
import { loadApplicationOrFail, loadJobOfApplication } from "./loaders";
import { moveApplication } from "./moves";
import { hiddenItemIds } from "./masterResume";
import { judgePageFill } from "./pageFill";
import { REMAKE_NOTE } from "./tailoring";
import { checkDraftContent, schemaErrorsOf } from "./resumeChecks";
import { savePreview } from "./resumePdf";
import { buildResumeHeader, chooseShortId, currentLook, versionIdFor, type ResumeLook } from "./resumeVersions";
import { conflict, failed, succeeded, type Outcome } from "./serviceError";

const DRAFTABLE_STATUSES = ["Scored", "Long shot", "Tailored"];
// A tailor run may revise a draft it saved itself while the person has not decided on it yet: the reviewer pass
// reads the saved draft, and its findings must be fixable (#57). Real runs reviewed after saving, and every finding
// was left unresolved because the draft could no longer change. Only the run that holds the application may do this.
const REVISABLE_BY_ITS_RUN = "Awaiting approval";

export async function submitResumeDraft(
  ctx: ServerContext,
  request: { applicationId: string; body: unknown; editNote?: string | null; isRunRevision?: boolean },
): Promise<Outcome<SubmitResumeDraftOutput>> {
  const application = loadApplicationOrFail(ctx, request.applicationId);
  const isRevision = request.isRunRevision === true && application.status === REVISABLE_BY_ITS_RUN;
  if (!DRAFTABLE_STATUSES.includes(application.status) && !isRevision) {
    throw conflict("not-draftable", `This application is "${application.status}", so its resume can't be changed by a run.`, "Move on to the next application.");
  }
  const notRequested = refuseUnrequestedLongShot(ctx, application);
  if (notRequested !== null) return failed([notRequested]);

  const parsed = ResumeBody.safeParse(request.body);
  if (!parsed.success) return failed(schemaErrorsOf(parsed.error));

  const job = loadJobOfApplication(ctx, application);
  const contentErrors = checkDraftContent(ctx, application, job, parsed.data);
  if (contentErrors.length > 0) return failed(contentErrors);

  const header = buildResumeHeader(getProfileSection(ctx.db, "contact"));
  const look = currentLook(ctx.db);
  const versionId = versionIdFor(parsed.data, header, look);
  const storyItems = listStoryItems(ctx.db);
  const printAs = { templateVersion: look.templateVersion, style: look.style };
  const pdf = await ctx.renderer.renderResumePdf({ header, body: parsed.data, storyItems, versionId, ...printAs });
  const pdfErrors = await checkRenderedPdf(ctx, pdf);
  if (pdfErrors.length > 0) return failed(pdfErrors);

  // How full the one page is (#56): too short is refused while Your story has more to add.
  const { pageFill } = ctx.renderer.measureResume({ header, body: parsed.data, storyItems, versionId, ...printAs });
  const hidden = hiddenItemIds(ctx);
  const usableItems = storyItems.filter((item) => item.status === "confirmed" && !hidden.has(item.id));
  // Only the person's own words may ask for a shorter page; "Make it again" carries the server's note, not a request.
  const isEditRequest = (request.editNote ?? "").trim() !== "" && request.editNote !== REMAKE_NOTE;
  const fill = judgePageFill(ctx, { body: parsed.data, pageFill, usableItems, isEditRequest });
  if (fill.errors.length > 0) return failed(fill.errors);
  // A kept line that dropped a number or a scale phrase (#57): not refused, but the run and Review are told.
  const lostDetails = findLostDetails(parsed.data, storyItems).map((detail) => ({
    code: "lost-detail" as const,
    message: describeLostDetail(detail),
    path: detail.path,
  }));
  const notes = [...fill.notes, ...lostDetails];

  saveDraft(ctx, application, parsed.data, header, { versionId, look }, { pageFill, notes });
  savePreview(ctx, versionId, pdf);
  finishApplicationChange(ctx, application.id);

  const shortId = chooseShortId(ctx.db, versionId);
  return succeeded({
    versionId,
    shortId,
    status: "Awaiting approval",
    coverage: coverageOf(ctx, application.id, parsed.data),
    pageFill,
    notes,
  });
}

// A draft only gets this far with a plan (checkDraftContent refuses one without), so the plan is there.
function coverageOf(ctx: ServerContext, applicationId: string, body: ResumeBody): KeywordCoverage {
  const plan = getTailoringPlan(ctx.db, applicationId);
  if (plan === null) return { shown: 0, total: 0, missing: [] };
  return measureKeywordCoverage(body, plan, listStoryItems(ctx.db));
}

// A long shot is tailored only when the person clicks Tailor, which logs a "tailor-requested" event.
function refuseUnrequestedLongShot(ctx: ServerContext, application: Application): { code: string; message: string } | null {
  if (application.status !== "Long shot") return null;
  const wasRequested = listHistoryEvents(ctx.db, application.id).some((event) => event.type === "tailor-requested");
  if (wasRequested) return null;
  return {
    code: "tailor-not-requested",
    message: "This job is a long shot, and long shots are only tailored when the person asks. Do not make a resume for it.",
  };
}

// The rendered file must be exactly one page, and the printed text must not hold a banned word
// (the text of the PDF can differ from the text that went in, for example through hyphenation).
async function checkRenderedPdf(ctx: ServerContext, pdf: Uint8Array): Promise<ResumeCheckError[]> {
  const { pages, text } = await readPdf(pdf);
  const errors: ResumeCheckError[] = [];
  if (pages !== 1) {
    errors.push({
      code: "pages",
      path: "resume",
      message: `The resume is ${pages} pages long and must fit on exactly one. Remove a bullet or shorten some lines.`,
    });
  }
  const banned = getProfileSection(ctx.db, "rules").bannedTerms;
  errors.push(...findBannedTerms([{ path: "resume.pdf", text }], banned, "banned-in-pdf"));
  return errors;
}

// One transaction: the version, the application's use of it, and the moves to Tailored and Awaiting approval.
function saveDraft(
  ctx: ServerContext,
  application: Application,
  body: ResumeBody,
  header: ResumeHeader,
  { versionId, look }: { versionId: SubmitResumeDraftOutput["versionId"]; look: ResumeLook },
  report: { pageFill: number; notes: DraftNote[] },
): void {
  const now = ctx.now().toISOString();
  ctx.db.transaction(() => {
    const shortId = chooseShortId(ctx.db, versionId);
    insertResumeVersionIfNew(ctx.db, {
      versionId,
      shortId,
      body,
      headerHash: headerHash(header),
      templateVersion: look.templateVersion,
      styleId: look.styleId,
      createdAt: now,
    });
    insertApplicationResumeIfNew(ctx.db, { applicationId: application.id, versionId, createdAt: now });
    // The fingerprint of Your story this draft was made from, so Review can say when the story changed since.
    saveDraftReport(ctx.db, {
      applicationId: application.id,
      versionId,
      storyVersion: storyVersionOf(listStoryItems(ctx.db)),
      pageFill: report.pageFill,
      notes: report.notes,
      createdAt: now,
    });
    updateApplicationFields(ctx.db, application.id, { resumeVersion: versionId, tailorError: null }, now);

    // A run revising its own saved draft keeps the application where it is: only the resume changes (#57).
    if (application.status === REVISABLE_BY_ITS_RUN) {
      recordHistory(ctx, { applicationId: application.id, actor: "run", type: "resume-drafted", detail: `Resume ${shortId}, revised after a second reader` });
      return;
    }

    // A first draft goes Scored or Long shot to Tailored (the run), then on to Awaiting approval (the server).
    // A draft that answers an edit request starts from Tailored already.
    if (application.status !== "Tailored") {
      moveApplication(ctx, { application, to: "Tailored", actor: "run", via: "submit_resume_draft", detail: `Resume ${shortId}` });
    }
    moveApplication(ctx, {
      application: { id: application.id, status: "Tailored" },
      to: "Awaiting approval",
      actor: "server",
      via: "submit_resume_draft",
    });
    recordHistory(ctx, { applicationId: application.id, actor: "run", type: "resume-drafted", detail: `Resume ${shortId}` });
  });
}
