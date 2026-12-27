import { afterEach, describe, expect, it } from "vitest";
import { getApplication, getLiveApproval, listHistoryEvents, listRunTasks, listRunsByStatus, listStoryItems, updateRun } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { getApplicationDetail } from "./applicationDetail";
import { approveApplication } from "./approvals";
import { submitResumeDraft } from "./resumes";
import { cancelRun } from "./runLifecycle";
import { addStoryItem, confirmStoryItems, editStoryItem, rejectStoryItem } from "./story";
import { admitAfterHuntOrPaste, remakeResumes, requestTailor } from "./tailoring";
import { getToday } from "./today";
import { aScoredApplication, alexMasterBody, anApplicationAwaitingApproval, closeTestContexts, createTestContext } from "./testSupport";

afterEach(closeTestContexts);

function dropEveryAchievement(ctx: ServerContext): void {
  for (const item of listStoryItems(ctx.db)) {
    if (item.kind === "achievement" && item.status !== "rejected") rejectStoryItem(ctx, item.id);
  }
}

function aNewConfirmedAchievement(ctx: ServerContext): void {
  addStoryItem(ctx, {
    kind: "achievement",
    parentId: "exp-northwind",
    data: { text: "Cut deploy time 30% by caching Docker layers", tools: ["Docker"], numbers: ["30%"] },
    keywords: [],
  });
}

describe("with no confirmed achievement", () => {
  it("starts no tailor run after a hunt, and lists no job as left without a resume", () => {
    const ctx = createTestContext();
    const applicationId = aScoredApplication(ctx);
    dropEveryAchievement(ctx);

    const report = admitAfterHuntOrPaste(ctx);

    expect(report).toEqual({ runId: null, admitted: 0, refused: 0 });
    expect(getApplication(ctx.db, applicationId)?.tailorError).toBeNull();
    const today = getToday(ctx);
    expect(today.needsYou.filter((item) => item.kind === "not-tailored")).toEqual([]);
    expect(today.story).toMatchObject({ confirmedAchievements: 0 });
  });

  it("refuses Tailor at once, saying what to confirm, instead of after a run", () => {
    const ctx = createTestContext();
    const applicationId = aScoredApplication(ctx, {}, { score: 55 });
    dropEveryAchievement(ctx);

    expect(() => requestTailor(ctx, applicationId)).toThrowError(expect.objectContaining({ code: "no-achievements" }));
    expect(listRunsByStatus(ctx.db, ["queued"])).toEqual([]);
  });
});

describe("a resume made before a change to Your story", () => {
  it("is current when nothing confirmed changed since", async () => {
    const ctx = createTestContext();
    const applicationId = await anApplicationAwaitingApproval(ctx);

    expect(getApplicationDetail(ctx, applicationId).resumeOutOfDate).toBe(false);
    expect(getToday(ctx).story.outOfDateResumes).toBe(0);
  });

  it("is out of date once an achievement is confirmed later, and says so on Review and Today", async () => {
    const ctx = createTestContext();
    const applicationId = await anApplicationAwaitingApproval(ctx);

    aNewConfirmedAchievement(ctx);

    expect(getApplicationDetail(ctx, applicationId).resumeOutOfDate).toBe(true);
    const today = getToday(ctx);
    expect(today.story.outOfDateResumes).toBe(1);
    expect(today.needsYou.find((item) => item.kind === "review")?.detail).toContain("Made before Your story or Jobgoblin last changed");
  });

  it("does not count an item that only went back to waiting and came back the same", async () => {
    const ctx = createTestContext();
    const applicationId = await anApplicationAwaitingApproval(ctx);
    const latency = listStoryItems(ctx.db).find((item) => item.id === "ach-northwind-latency");

    editStoryItem(ctx, "ach-northwind-latency", { data: latency?.data ?? { text: "", tools: [], numbers: [] }, keywords: [] });
    confirmStoryItems(ctx, ["ach-northwind-latency"]);

    expect(getApplicationDetail(ctx, applicationId).resumeOutOfDate).toBe(false);
  });

  it("is made again in one tailor run that carries the reason as its edit note", async () => {
    const ctx = createTestContext();
    const first = await anApplicationAwaitingApproval(ctx, { jobId: "greenhouse:acmecloud:3001" });
    const second = await anApplicationAwaitingApproval(ctx, { jobId: "greenhouse:brightpath:3002", company: "BrightPath" });
    aNewConfirmedAchievement(ctx);

    const response = remakeResumes(ctx);

    expect(response.count).toBe(2);
    const [run] = listRunsByStatus(ctx.db, ["queued"]);
    expect(run?.input.editNote).toContain("Your story changed");
    expect(listRunTasks(ctx.db, run?.id ?? "").map((task) => task.applicationId).sort()).toEqual([first, second].sort());
    expect(getApplication(ctx.db, first)?.status).toBe("Tailored");
  });

  it("makes nothing again when every resume is current", async () => {
    const ctx = createTestContext();
    await anApplicationAwaitingApproval(ctx);

    expect(remakeResumes(ctx)).toEqual({ runId: null, count: 0 });
  });
});

// What a person who updated Jobgoblin has: a draft whose fingerprint was made under the older resume rules.
function madeUnderOlderRules(ctx: ServerContext, applicationId: string): void {
  ctx.db.sqlite.prepare("UPDATE draft_reports SET story_version = 'older-rules' WHERE application_id = ?").run(applicationId);
}

async function anApprovedApplication(ctx: ServerContext): Promise<string> {
  const applicationId = await anApplicationAwaitingApproval(ctx);
  const dataSheetHash = getApplicationDetail(ctx, applicationId).dataSheetHash ?? "";
  await approveApplication(ctx, { applicationId, dataSheetHash, submitMode: "manual" });
  // The answers run approving queues has finished, as it has by the time the person comes back.
  for (const run of listRunsByStatus(ctx.db, ["queued"])) updateRun(ctx.db, run.id, { status: "done", endedAt: ctx.now().toISOString() });
  return applicationId;
}

describe("a resume made before an update changed the resume rules", () => {
  it("is out of date although Your story is the same", async () => {
    const ctx = createTestContext();
    const applicationId = await anApplicationAwaitingApproval(ctx);
    madeUnderOlderRules(ctx, applicationId);

    expect(getApplicationDetail(ctx, applicationId).resumeOutOfDate).toBe(true);
    expect(remakeResumes(ctx).count).toBe(1);
  });

  it("is named on an approved application, but Make them again leaves the approval alone", async () => {
    const ctx = createTestContext();
    const applicationId = await anApprovedApplication(ctx);
    madeUnderOlderRules(ctx, applicationId);

    expect(getApplicationDetail(ctx, applicationId).resumeOutOfDate).toBe(true);
    expect(getToday(ctx).needsYou.find((item) => item.kind === "ready-to-submit")?.detail).toContain("Open it to make the resume again");
    expect(remakeResumes(ctx)).toEqual({ runId: null, count: 0 });
    expect(getLiveApproval(ctx.db, applicationId)).not.toBeNull();
  });

  it("can be made again after approval, which takes the approval back until the new one is approved", async () => {
    const ctx = createTestContext();
    const applicationId = await anApprovedApplication(ctx);

    expect(remakeResumes(ctx, [applicationId]).count).toBe(1);

    expect(getApplication(ctx.db, applicationId)?.status).toBe("Tailored");
    expect(getLiveApproval(ctx.db, applicationId)).toBeNull();
    expect(getApplicationDetail(ctx, applicationId).actions.canMarkSubmitted).toBe(false);
    expect(listHistoryEvents(ctx.db, applicationId).map((event) => event.type)).toContain("approval-voided");

    const draft = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });
    expect(draft.ok).toBe(true);
    expect(getApplicationDetail(ctx, applicationId).actions.canApprove).toBe(true);
  });
});

describe("a resume sent back whose run ends without a new one", () => {
  it("is on Today with a way to try again, instead of being left in Tailored", async () => {
    const ctx = createTestContext();
    const applicationId = await anApplicationAwaitingApproval(ctx);
    const { runId } = remakeResumes(ctx, [applicationId]);
    expect(getToday(ctx).needsYou).toEqual([]);

    await cancelRun(ctx, runId ?? "");

    expect(getToday(ctx).needsYou).toMatchObject([{ kind: "not-tailored", id: applicationId, detail: expect.stringContaining("was not made") }]);
    expect(getApplicationDetail(ctx, applicationId).actions.canTailor).toBe(true);
    requestTailor(ctx, applicationId);
    expect(listRunsByStatus(ctx.db, ["queued"])).toHaveLength(1);
  });
});

describe("a paragraph that used to be the headline and is now the summary", () => {
  it("does not make an older resume say the person dropped a line", async () => {
    const ctx = createTestContext();
    const applicationId = await anApplicationAwaitingApproval(ctx);

    ctx.db.sqlite.prepare("UPDATE story_items SET kind = 'summary' WHERE kind = 'headline'").run();

    const detail = getApplicationDetail(ctx, applicationId);
    expect(detail.untracedLines).toEqual([]);
    expect(detail.resumeOutOfDate).toBe(true);
  });
});

describe("confirmStoryItems", () => {
  it("confirms every waiting item in one go and leaves decided ones as they are", () => {
    const ctx = createTestContext();
    const latency = listStoryItems(ctx.db).find((item) => item.id === "ach-northwind-latency");
    editStoryItem(ctx, "ach-northwind-latency", { data: latency?.data ?? { text: "", tools: [], numbers: [] }, keywords: [] });
    rejectStoryItem(ctx, "ach-northwind-oncall");

    const confirmed = confirmStoryItems(ctx, ["ach-northwind-latency", "ach-northwind-oncall"]);

    expect(confirmed.map((item) => item.id)).toEqual(["ach-northwind-latency"]);
    const statusOf = (id: string): string | undefined => listStoryItems(ctx.db).find((item) => item.id === id)?.status;
    expect(statusOf("ach-northwind-latency")).toBe("confirmed");
    expect(statusOf("ach-northwind-oncall")).toBe("rejected");
  });

  it("says plainly when an item does not exist, and confirms none", () => {
    const ctx = createTestContext();

    expect(() => confirmStoryItems(ctx, ["no-such-item"])).toThrowError(expect.objectContaining({ code: "not-found" }));
  });
});
