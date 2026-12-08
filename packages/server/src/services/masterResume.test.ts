import { afterEach, describe, expect, it } from "vitest";
import type { ResumeBody } from "@jobgoblin/schemas";
import { getMasterResume } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { getMasterResumeView, rebuildMasterResume, updateMasterPreferences } from "./masterResume";
import { submitResumeDraft } from "./resumes";
import { addStoryItem } from "./story";
import { getTailoringContext } from "./tailoringContext";
import { aRecordedPlan, aScoredApplication, alexMasterBody, anHonestPlan, closeTestContexts, createTestContext } from "./testSupport";
import { queueRun } from "./runs";

afterEach(closeTestContexts);

function bulletIds(body: ResumeBody | undefined): string[] {
  return [...(body?.sections.experience ?? []), ...(body?.sections.projects ?? [])].flatMap((entry) => entry.bullets.map((bullet) => bullet.src));
}

const PARENTS = ["exp-northwind", "exp-contoso", "proj-ledgerline"];

function manyAchievements(ctx: ServerContext, count: number): void {
  for (let n = 0; n < count; n++) {
    addStoryItem(ctx, {
      kind: "achievement",
      parentId: PARENTS[n % PARENTS.length] ?? "exp-northwind",
      data: { text: `Improved the reliability of internal service number ${n} with better alerting and clearer dashboards for the team`, tools: [], numbers: [] },
      keywords: [],
    });
  }
}

describe("rebuildMasterResume", () => {
  it("keeps every line of a short story, so nothing is dropped for no reason", () => {
    const ctx = createTestContext();

    const body = rebuildMasterResume(ctx);

    expect(new Set(bulletIds(body))).toEqual(new Set(bulletIds(alexMasterBody())));
  });

  it("fills one page and no more when Your story has more than fits", () => {
    const ctx = createTestContext();
    manyAchievements(ctx, 30);

    const view = getMasterResumeView(ctx);

    expect(view.pages).toBe(1);
    expect(view.pageFill).toBeGreaterThan(0.85);
  });
});

describe("updateMasterPreferences", () => {
  it("hides a line from the master, and no tailor run is offered it", () => {
    const ctx = createTestContext();
    const applicationId = aScoredApplication(ctx);
    const run = queueRun(ctx, { kind: "tailor", applicationIds: [applicationId], input: {} });

    updateMasterPreferences(ctx, { pinned: [], hidden: ["ach-northwind-oncall"], order: {} });

    expect(bulletIds(getMasterResume(ctx.db)?.body)).not.toContain("ach-northwind-oncall");
    const context = getTailoringContext(ctx, { runId: run.id, applicationId });
    expect(context.storyItems.map((item) => item.id)).not.toContain("ach-northwind-oncall");
  });

  it("refuses a draft that uses a hidden line", async () => {
    const ctx = createTestContext();
    const applicationId = aScoredApplication(ctx);
    updateMasterPreferences(ctx, { pinned: [], hidden: ["ach-northwind-oncall"], order: {} });
    const plan = anHonestPlan(ctx);
    aRecordedPlan(ctx, applicationId, { ...plan, bestItemIds: plan.bestItemIds.filter((id) => id !== "ach-northwind-oncall") });

    const outcome = await submitResumeDraft(ctx, { applicationId, body: alexMasterBody() });

    expect(outcome).toMatchObject({ ok: false, errors: expect.arrayContaining([expect.objectContaining({ code: "hidden" })]) });
  });

  it("keeps a pinned line on a full page and puts the person's order first", () => {
    const ctx = createTestContext();
    manyAchievements(ctx, 30);

    const view = updateMasterPreferences(ctx, {
      pinned: ["ach-northwind-oncall"],
      hidden: [],
      order: { "exp-northwind": ["ach-northwind-oncall"] },
    });

    expect(view.body.sections.experience[0]?.bullets[0]?.src).toBe("ach-northwind-oncall");
    expect(view.pages).toBe(1);
  });

  it("drops ids that are not confirmed items, and never keeps a line both hidden and pinned", () => {
    const ctx = createTestContext();

    const view = updateMasterPreferences(ctx, {
      pinned: ["no-such-item", "ach-northwind-latency"],
      hidden: ["ach-northwind-latency"],
      order: { "exp-northwind": ["no-such-item"] },
    });

    expect(view.preferences).toEqual({ pinned: [], hidden: ["ach-northwind-latency"], order: { "exp-northwind": [] } });
  });
});
