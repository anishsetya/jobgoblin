// The person's own layout on the server: reading it from a PDF, choosing it, and resumes that keep the layout they
// were made with. Also the rule that a tailored resume keeps every job on the main resume.
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getApplication, getResumeVersion, saveMasterResume } from "@jobgoblin/storage";
import { STYLED_TEMPLATE_VERSION, TEMPLATE_VERSION } from "@jobgoblin/render";
import { submitResumeDraft } from "./resumes";
import { resolveCurrentResume } from "./currentResume";
import { chooseResumeLayout, getResumeLayoutView, uploadResumeLook } from "./resumeLayout";
import { aPlannedApplication, alexMasterBody, closeTestContexts, createTestContext } from "./testSupport";
import { ServiceError } from "./serviceError";

afterEach(closeTestContexts);

function repoFile(...parts: string[]): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, "..", "..", "..", "..", ...parts)));
}

const ALEX_PDF = { fileName: "alex-rivera.pdf", bytes: repoFile("fixtures", "resumes", "alex-rivera.pdf") };

async function versionOfDraft(ctx: ReturnType<typeof createTestContext>, applicationId: string) {
  const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.errors));
  const version = getResumeVersion(ctx.db, outcome.value.versionId);
  if (version === null) throw new Error("The draft's version was not saved.");
  return version;
}

describe("the resume layout", () => {
  it("uses the standard layout until a style has been read", () => {
    const ctx = createTestContext();

    expect(getResumeLayoutView(ctx)).toEqual({ layout: "standard", style: null, unreadableReason: null });
    expect(() => chooseResumeLayout(ctx, "original")).toThrow(ServiceError);
  });

  it("reads the look of an uploaded PDF and switches new resumes to it", async () => {
    const ctx = createTestContext();

    const view = await uploadResumeLook(ctx, ALEX_PDF);

    expect(view.layout).toBe("original");
    expect(view.style).toMatchObject({ sourceFileName: "alex-rivera.pdf", style: { paper: "us-letter" } });
  });

  it("refuses a file whose look can't be read, and keeps the layout as it was", async () => {
    const ctx = createTestContext();

    await expect(uploadResumeLook(ctx, { fileName: "resume.docx", bytes: new TextEncoder().encode("PK not a pdf") })).rejects.toThrow(/PDF/);
    expect(getResumeLayoutView(ctx).layout).toBe("standard");
  });

  it("prints a new draft in the person's layout, with a version id of its own", async () => {
    const ctx = createTestContext();
    const standard = await versionOfDraft(ctx, aPlannedApplication(ctx));
    await uploadResumeLook(ctx, ALEX_PDF);

    const styled = await versionOfDraft(ctx, aPlannedApplication(ctx, { jobId: "greenhouse:contoso:2002", company: "Contoso", url: "https://boards.example.com/contoso/jobs/2002" }));

    expect(standard).toMatchObject({ templateVersion: TEMPLATE_VERSION, styleId: null });
    expect(styled).toMatchObject({ templateVersion: STYLED_TEMPLATE_VERSION, styleId: getResumeLayoutView(ctx).style?.id });
    expect(styled.versionId).not.toBe(standard.versionId);
  });

  it("keeps a draft's layout after the person switches back to the standard one", async () => {
    const ctx = createTestContext();
    await uploadResumeLook(ctx, ALEX_PDF);
    const applicationId = aPlannedApplication(ctx);
    const styled = await versionOfDraft(ctx, applicationId);

    chooseResumeLayout(ctx, "standard");

    const application = getApplication(ctx.db, applicationId);
    const current = application === null ? null : resolveCurrentResume(ctx, application);
    expect(current?.versionId).toBe(styled.versionId);
    expect(current?.look.templateVersion).toBe(STYLED_TEMPLATE_VERSION);
  });
});

describe("keeping every job", () => {
  it("refuses a draft that leaves out a job on the main resume, and names it", async () => {
    const ctx = createTestContext();
    saveMasterResume(ctx.db, alexMasterBody(), ctx.now().toISOString());
    const applicationId = aPlannedApplication(ctx);
    const body = alexMasterBody();
    const dropped = body.sections.experience.pop();

    const outcome = await submitResumeDraft(ctx, { applicationId, body });

    expect(outcome.ok).toBe(false);
    const missing = outcome.ok ? [] : outcome.errors.filter((error) => error.code === "job-missing");
    expect(missing).toEqual([expect.objectContaining({ path: "sections.experience", message: expect.stringContaining(dropped?.src ?? "?") })]);
  });
});
