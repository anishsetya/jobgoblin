import { afterEach, describe, expect, it } from "vitest";
import { getApplication, listRunTasks, listRunsByStatus, listStoryItems } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { getApplicationDetail } from "./applicationDetail";
import { addStoryItem, confirmStoryItems, editStoryItem, rejectStoryItem } from "./story";
import { admitAfterHuntOrPaste, remakeResumes, requestTailor } from "./tailoring";
import { getToday } from "./today";
import { aScoredApplication, anApplicationAwaitingApproval, closeTestContexts, createTestContext } from "./testSupport";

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
    expect(today.needsYou.find((item) => item.kind === "review")?.detail).toContain("Made before your last change to Your story");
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
