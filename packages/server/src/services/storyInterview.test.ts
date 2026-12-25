import { afterEach, describe, expect, it } from "vitest";
import type { ProposedStoryItem, Run, StoryInterviewAnswers } from "@jobgoblin/schemas";
import { getRun, getStoryItem, listRunsByStatus, listStoryItems } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { confirmStoryItem, rejectStoryItems } from "./story";
import { getStoryInterviewForRun, listInterviews, saveInterviewAnswers, startStoryRun } from "./storyInterview";
import { EMPLOYER_LINE_NOTE, proposeStoryItems } from "./storyProposals";
import { closeTestContexts, createTestContext } from "./testSupport";

afterEach(closeTestContexts);

const NORTHWIND = "exp-northwind";

function answers(overrides: Partial<StoryInterviewAnswers>): StoryInterviewAnswers {
  return { built: "", tools: "", scale: "", part: "", outcome: "", ...overrides };
}

function anAchievement(overrides: Partial<ProposedStoryItem> & { text: string }): ProposedStoryItem {
  const { text, ...rest } = overrides;
  return {
    tempId: "t1",
    kind: "achievement",
    parentTempId: null,
    parentId: NORTHWIND,
    editOf: null,
    note: null,
    data: { text, tools: [], numbers: [] },
    keywords: [],
    ...rest,
  };
}

// A story run started for Northwind after the person answered its questions.
function aStoryRunForNorthwind(ctx: ServerContext, given: Partial<StoryInterviewAnswers>): Run {
  saveInterviewAnswers(ctx, NORTHWIND, answers(given));
  return startStoryRun(ctx, [NORTHWIND]);
}

function proposeAsStoryRun(ctx: ServerContext, run: Run, items: ProposedStoryItem[]) {
  return proposeStoryItems(ctx, items, { kind: "story", roleIds: run.input.storyItemIds ?? [] });
}

describe("the interview answers", () => {
  it("lists an empty interview for every job and project, then keeps what the person saves", () => {
    const ctx = createTestContext();

    expect(listInterviews(ctx).interviews.map((interview) => interview.itemId).sort()).toEqual(["exp-contoso", NORTHWIND, "proj-ledgerline"].sort());

    saveInterviewAnswers(ctx, NORTHWIND, answers({ tools: "Go, Kafka" }));

    expect(listInterviews(ctx).interviews.find((interview) => interview.itemId === NORTHWIND)?.answers.tools).toBe("Go, Kafka");
  });

  it("refuses answers for something that is not a job or project", () => {
    const ctx = createTestContext();

    expect(() => saveInterviewAnswers(ctx, "ach-northwind-latency", answers({ built: "x" }))).toThrowError(expect.objectContaining({ code: "not-found" }));
  });

  it("starts no story run before any question is answered", () => {
    const ctx = createTestContext();

    expect(() => startStoryRun(ctx, [NORTHWIND])).toThrowError(expect.objectContaining({ code: "no-answers" }));
    expect(listRunsByStatus(ctx.db, ["queued"])).toEqual([]);
  });

  it("starts one story run for the jobs answered about, and the run reads their answers and lines", () => {
    const ctx = createTestContext();

    const run = aStoryRunForNorthwind(ctx, { built: "The carrier rate importer" });
    const interview = getStoryInterviewForRun(ctx, getRun(ctx.db, run.id) ?? run);

    expect(run.kind).toBe("story");
    expect(interview.roles.map((role) => role.item.id)).toEqual([NORTHWIND]);
    expect(interview.roles[0]?.answers.built).toBe("The carrier rate importer");
    expect(interview.roles[0]?.achievements.length).toBeGreaterThan(0);
  });
});

describe("a story run's suggestions say only what the person said", () => {
  it("adds a pending achievement under the job when its tools and numbers come from the answers", () => {
    const ctx = createTestContext();
    const run = aStoryRunForNorthwind(ctx, { built: "The carrier rate importer", tools: "Go, Kafka", scale: "40 carriers" });

    const outcome = proposeAsStoryRun(ctx, run, [
      anAchievement({ text: "Wrote the carrier rate importer in Go and Kafka for 40 carriers", data: { text: "Wrote the carrier rate importer in Go and Kafka for 40 carriers", tools: ["Go", "Kafka"], numbers: ["40"] } }),
    ]);

    expect(outcome.ok).toBe(true);
    const added = listStoryItems(ctx.db).find((item) => item.data.text.startsWith("Wrote the carrier"));
    expect(added).toMatchObject({ status: "pending", parentId: NORTHWIND });
  });

  it("makes a suggested change a line of its own when the person left out the line it would replace", () => {
    const ctx = createTestContext();
    const run = aStoryRunForNorthwind(ctx, { built: "The Redis cache for the orders service" });
    proposeAsStoryRun(ctx, run, [anAchievement({ text: "Cut p95 latency of the orders service 40% with a Redis cache", parentId: null, editOf: "ach-northwind-latency" })]);
    const suggestion = listStoryItems(ctx.db).find((item) => item.editOf === "ach-northwind-latency");
    rejectStoryItems(ctx, ["ach-northwind-latency"]);

    const confirmed = confirmStoryItem(ctx, suggestion?.id ?? "");

    expect(confirmed).toMatchObject({ status: "confirmed", parentId: NORTHWIND });
    expect(confirmed.editOf ?? null).toBeNull(); // an ordinary line now, so every screen shows it
  });

  it("marks a line written from the person's answers, so the page can say where it came from", () => {
    const ctx = createTestContext();
    const run = aStoryRunForNorthwind(ctx, { built: "The carrier rate importer" });

    proposeAsStoryRun(ctx, run, [anAchievement({ text: "Wrote the carrier rate importer" })]);

    expect(listStoryItems(ctx.db).find((item) => item.data.text === "Wrote the carrier rate importer")?.note).toBe("Claude wrote this from your answers.");
  });

  it("refuses a stronger verb than the person used for their part", () => {
    const ctx = createTestContext();
    const run = aStoryRunForNorthwind(ctx, { built: "The carrier rate importer", part: "I contributed to it with two others" });

    const outcome = proposeAsStoryRun(ctx, run, [anAchievement({ text: "Spearheaded the carrier rate importer" })]);

    expect(outcome).toMatchObject({ ok: false, errors: [expect.objectContaining({ code: "not-said", message: expect.stringContaining("spearheaded") })] });
  });

  it("refuses 'led' for a new line even though another line of the same job says it", () => {
    const ctx = createTestContext(); // Alex's Northwind job has "Led the migration of 12 services ..."
    const run = aStoryRunForNorthwind(ctx, { built: "The carrier rate importer", part: "I contributed to it" });

    const outcome = proposeAsStoryRun(ctx, run, [anAchievement({ text: "Led the carrier rate importer" })]);

    expect(outcome).toMatchObject({ ok: false, errors: [expect.objectContaining({ code: "not-said" })] });
  });

  it("refuses a tool or a number the person never mentioned", () => {
    const ctx = createTestContext();
    const run = aStoryRunForNorthwind(ctx, { built: "The carrier rate importer", tools: "Go" });

    const outcome = proposeAsStoryRun(ctx, run, [
      anAchievement({ text: "Wrote the carrier rate importer in Rust for 300 carriers", data: { text: "Wrote the carrier rate importer in Rust for 300 carriers", tools: ["Rust"], numbers: ["300"] } }),
    ]);

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.errors.map((error) => error.message).join(" ")).toMatch(/Rust/);
    expect(outcome.errors.map((error) => error.message).join(" ")).toMatch(/300/);
  });

  it("only adds to the jobs the run was started for", () => {
    const ctx = createTestContext();
    const run = aStoryRunForNorthwind(ctx, { built: "The carrier rate importer" });

    const outcome = proposeAsStoryRun(ctx, run, [anAchievement({ text: "Wrote the carrier rate importer", parentId: "exp-contoso" })]);

    expect(outcome).toMatchObject({ ok: false, errors: [expect.objectContaining({ code: "wrong-parent" })] });
  });

  it("rewrites the original line when the person confirms a suggested edit, and the suggestion goes away", () => {
    const ctx = createTestContext();
    const run = aStoryRunForNorthwind(ctx, { built: "The on-call runbooks", tools: "PagerDuty" });
    const original = getStoryItem(ctx.db, "ach-northwind-oncall");
    const betterText = `${original?.data.text ?? ""} in PagerDuty`;

    const outcome = proposeAsStoryRun(ctx, run, [
      anAchievement({ text: betterText, parentId: null, editOf: "ach-northwind-oncall", data: { text: betterText, tools: ["PagerDuty"], numbers: original?.data.numbers ?? [] } }),
    ]);
    expect(outcome.ok).toBe(true);
    const suggestion = listStoryItems(ctx.db).find((item) => item.editOf === "ach-northwind-oncall");

    confirmStoryItem(ctx, suggestion?.id ?? "");

    expect(getStoryItem(ctx.db, "ach-northwind-oncall")).toMatchObject({ status: "confirmed", data: { text: betterText, tools: ["PagerDuty"] } });
    expect(getStoryItem(ctx.db, suggestion?.id ?? "")).toBeNull();
  });
});

describe("setup proposals", () => {
  it("flags a line that describes the employer instead of the person's work", () => {
    const ctx = createTestContext({ withAlexRivera: false });

    proposeStoryItems(ctx, [
      { ...anAchievement({ text: "x" }), tempId: "job", kind: "experience", parentId: null, data: { text: "Engineer at Acme", tools: [], numbers: [] } },
      { ...anAchievement({ text: "Experienced working in a high-growth fintech company" }), tempId: "a", parentId: null, parentTempId: "job" },
    ]);

    const flagged = listStoryItems(ctx.db).find((item) => item.kind === "achievement");
    expect(flagged?.note).toBe(EMPLOYER_LINE_NOTE);
  });
});
