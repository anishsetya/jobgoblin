import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ResumeBody } from "@jobgoblin/schemas";
import { getApplication, getApplicationResume, getDraftReport, listHistoryEvents, saveProfileSection } from "@jobgoblin/storage";
import { requestTailor } from "./tailoring";
import { submitResumeDraft } from "./resumes";
import { addStoryItem } from "./story";
import {
  aPlannedApplication,
  alexMasterBody,
  closeTestContexts,
  createTestContext,
} from "./testSupport";

afterEach(closeTestContexts);

// The master resume with the text of one bullet changed.
function withBulletText(src: string, text: string): ResumeBody {
  const body = alexMasterBody();
  for (const entry of body.sections.experience) {
    for (const bullet of entry.bullets) if (bullet.src === src) bullet.text = text;
  }
  return body;
}

describe("submitResumeDraft", () => {
  it("passes the master resume and moves the application to Awaiting approval", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    expect(outcome).toMatchObject({ ok: true, value: { status: "Awaiting approval" } });
    expect(getApplication(ctx.db, applicationId)).toMatchObject({ status: "Awaiting approval" });
  });

  it("saves the resume as a draft version for the application and logs it", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    const versionId = outcome.ok ? outcome.value.versionId : "";
    expect(getApplicationResume(ctx.db, applicationId, versionId)).toMatchObject({ state: "draft" });
    expect(getApplication(ctx.db, applicationId)?.resumeVersion).toBe(versionId);
    expect(listHistoryEvents(ctx.db, applicationId).map((event) => event.type)).toContain("resume-drafted");
  });

  it("keeps a preview PDF in the app data folder", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    const versionId = outcome.ok ? outcome.value.versionId : "";
    expect(fs.existsSync(path.join(ctx.appDataDir, "previews", `${versionId}.pdf`))).toBe(true);
  });

  it("returns an untraced bullet as a value, not an exception", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    const body = alexMasterBody();
    body.sections.experience[0]?.bullets.push({ src: "ach-made-up", text: "Invented a new database" });

    const outcome = await submitResumeDraft(ctx, { applicationId, body });

    expect(outcome.ok).toBe(false);
    expect(outcome.ok ? [] : outcome.errors.map((error) => error.code)).toContain("untraced");
    expect(getApplication(ctx.db, applicationId)?.status).toBe("Scored");
  });

  it("returns an inflated verb as a value", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    const body = withBulletText("ach-northwind-oncall", "Led the on-call rotation and wrote 15 runbooks for incident response");

    const outcome = await submitResumeDraft(ctx, { applicationId, body });

    expect(outcome.ok ? [] : outcome.errors.map((error) => error.code)).toContain("inflated-verb");
  });

  it("reports every problem at once so the run can fix them in one go", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    const body = withBulletText("ach-northwind-oncall", "Led the on-call rotation as a ninja");
    body.sections.experience[0]?.bullets.push({ src: "ach-made-up", text: "Invented a new database" });

    const outcome = await submitResumeDraft(ctx, { applicationId, body });

    const codes = outcome.ok ? [] : outcome.errors.map((error) => error.code);
    expect(codes).toEqual(expect.arrayContaining(["untraced", "inflated-verb", "banned"]));
  });

  it("returns a body that is not a resume as schema errors", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: { headline: "no" } });

    expect(outcome.ok ? [] : outcome.errors.map((error) => error.code)).toContain("schema");
  });

  it("refuses a long shot that the person did not ask to have tailored", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx, {}, { score: 55 });

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    expect(outcome).toMatchObject({ ok: false, errors: [{ code: "tailor-not-requested" }] });
    expect(getApplication(ctx.db, applicationId)?.status).toBe("Long shot");
  });

  it("accepts a long shot once the person has clicked Tailor", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx, {}, { score: 55 });
    requestTailor(ctx, applicationId);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    expect(outcome.ok).toBe(true);
  });

  it("refuses a draft for an application that is past tailoring", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx, {}, { score: 20 });

    await expect(submitResumeDraft(ctx, { applicationId, body: alexMasterBody() })).rejects.toMatchObject({
      code: "not-draftable",
    });
  });
});

describe("how full the page is (#56)", () => {
  function aConfirmedAchievementNotOnTheMaster(ctx: ReturnType<typeof createTestContext>): string {
    return addStoryItem(ctx, {
      kind: "achievement",
      parentId: "exp-northwind",
      data: { text: "Cut the cost of the nightly batch jobs 35% by moving them to spot instances", tools: [], numbers: ["35%"] },
      keywords: [],
    }).id;
  }

  it("refuses a short page while Your story has a confirmed achievement the draft leaves out, naming it", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    const unusedId = aConfirmedAchievementNotOnTheMaster(ctx);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    const shortPage = outcome.errors.find((error) => error.code === "page-short");
    expect(shortPage?.message).toContain(unusedId);
    expect(shortPage?.message).toMatch(/only \d+% full/);
  });

  it("accepts a short page with a note for Review when every confirmed achievement is on it", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.value.pageFill).toBeLessThan(0.85);
    expect(outcome.value.notes.map((note) => note.code)).toEqual(["short-page"]);
    expect(getDraftReport(ctx.db, applicationId, outcome.value.versionId)?.notes.map((note) => note.code)).toEqual(["short-page"]);
  });

  it("does not ask for an unused achievement whose text has a banned word", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    aConfirmedAchievementNotOnTheMaster(ctx);
    saveProfileSection(ctx.db, "rules", { bannedTerms: ["spot instances"] }, ctx.now().toISOString());

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    expect(outcome.ok).toBe(true);
  });

  it("only notes a short page for a request edit, which may have asked for fewer lines", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    aConfirmedAchievementNotOnTheMaster(ctx);

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody(), editNote: "Keep the three strongest bullets" });

    expect(outcome.ok).toBe(true);
  });
});

describe("a run revising the draft it saved (#57)", () => {
  it("replaces the resume while it awaits approval, without moving the application", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    const first = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });
    const revised = withBulletText("ach-northwind-oncall", "Contributed to the on-call rotation, writing 15 runbooks for incident response");

    const outcome = await submitResumeDraft(ctx, { applicationId, body: revised, isRunRevision: true });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok || !first.ok) return;
    expect(outcome.value.versionId).not.toBe(first.value.versionId);
    expect(getApplication(ctx.db, applicationId)).toMatchObject({ status: "Awaiting approval", resumeVersion: outcome.value.versionId });
    expect(listHistoryEvents(ctx.db, applicationId).at(-1)?.detail).toContain("revised after a second reader");
  });

  it("refuses to change a draft awaiting approval for anyone but the run that holds it", async () => {
    const ctx = createTestContext();
    const applicationId = aPlannedApplication(ctx);
    await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    await expect(submitResumeDraft(ctx, { applicationId, body: alexMasterBody() })).rejects.toMatchObject({ code: "not-draftable" });
  });
});
