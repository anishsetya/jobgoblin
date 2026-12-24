// The person's own resume layout: reading it from an uploaded PDF, and choosing which layout resumes print in.
// Only the look is kept (page, font, sizes, colors, spacing); the file and its text are not stored here.
// Spec: ARCHITECTURE.md section 8.1; section 11 (GET and PUT /api/resume-layout, POST /api/resume-layout/upload).
import type { ResumeLayout, ResumeLayoutResponse } from "@jobgoblin/schemas";
import { getResumeLayout, saveUploadedLook, setResumeLayoutChoice, type UploadedLook } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { announceProfileChange, saveChangesSoon } from "./changes";
import { rebuildMasterResume } from "./masterResume";
import { invalid } from "./serviceError";

const PDF_SIGNATURE = "%PDF-";
const WORD_FILE_REASON = "Jobgoblin copies the layout of PDF resumes. Save your resume as a PDF and upload it again to use your own layout.";
const LOOK_FAILED_REASON = "Jobgoblin couldn't read your resume's layout, so resumes use the standard layout.";

// The look is a bonus: a file whose look can't be read is still a good resume, and resumes use the standard layout.
export async function readLook(ctx: ServerContext, bytes: Uint8Array, fileName: string): Promise<UploadedLook> {
  const isPdf = new TextDecoder().decode(bytes.subarray(0, PDF_SIGNATURE.length)) === PDF_SIGNATURE;
  if (!isPdf) return { ok: false, reason: WORD_FILE_REASON };
  try {
    const reading = await ctx.renderer.readResumeStyle(bytes);
    return reading.ok ? { ...reading, sourceFileName: fileName } : reading;
  } catch (error) {
    ctx.logger.warn({ code: "look-unreadable", cause: String(error) }, "A resume's layout could not be read.");
    return { ok: false, reason: LOOK_FAILED_REASON };
  }
}

export function getResumeLayoutView(ctx: ServerContext): ResumeLayoutResponse {
  return getResumeLayout(ctx.db);
}

// From Profile: reads only the look of a PDF, without importing its text or starting a run. A file whose look can't
// be read is refused with the reason, and the layout stays as it was.
export async function uploadResumeLook(ctx: ServerContext, upload: { fileName: string; bytes: Uint8Array }): Promise<ResumeLayoutResponse> {
  const look = await readLook(ctx, upload.bytes, upload.fileName);
  if (!look.ok) throw invalid("no-resume-style", look.reason, "Choose a PDF of your resume, with one column.", "file");
  saveUploadedLook(ctx.db, look, ctx.now().toISOString());
  return afterLayoutChange(ctx);
}

// New resumes use the chosen layout; resumes already made keep theirs.
export function chooseResumeLayout(ctx: ServerContext, layout: ResumeLayout): ResumeLayoutResponse {
  const current = getResumeLayout(ctx.db);
  if (layout === "original" && current.style === null) {
    throw invalid("no-resume-style", current.unreadableReason ?? "Jobgoblin hasn't read your resume's layout yet.", "Upload your resume as a PDF in Profile.", "layout");
  }
  setResumeLayoutChoice(ctx.db, layout, ctx.now().toISOString());
  return afterLayoutChange(ctx);
}

// The master is refitted, because the same lines fill the page differently in another layout.
function afterLayoutChange(ctx: ServerContext): ResumeLayoutResponse {
  rebuildMasterResume(ctx);
  announceProfileChange(ctx);
  saveChangesSoon(ctx);
  return getResumeLayout(ctx.db);
}
