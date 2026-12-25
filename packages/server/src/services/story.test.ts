import { afterEach, describe, expect, it } from "vitest";
import type { ProposedStoryItem } from "@jobgoblin/schemas";
import type { ServerContext } from "../context";
import { getMasterResume, getStoryItem, listStoryItems } from "@jobgoblin/storage";
import { addStoryItem, confirmStoryItem, editStoryItem, listStory, rejectStoryItem, rejectStoryItems, restoreStoryItems } from "./story";
import { proposeStoryItems } from "./storyProposals";
import { advanceTime, closeTestContexts, createTestContext } from "./testSupport";

afterEach(closeTestContexts);

const data = (text: string) => ({ text, tools: [], numbers: [] });

function proposal(overrides: Partial<ProposedStoryItem> & Pick<ProposedStoryItem, "tempId" | "kind">): ProposedStoryItem {
  return { parentTempId: null, parentId: null, editOf: null, note: null, data: data("Something"), keywords: [], ...overrides };
}

describe("Your story as the person edits it", () => {
  it("adds an item the person typed as already confirmed", () => {
    const ctx = createTestContext({ withAlexRivera: false });

    const item = addStoryItem(ctx, { kind: "skill", parentId: null, data: data("Rust"), keywords: [] });

    expect(item.status).toBe("confirmed");
    expect(listStory(ctx)).toHaveLength(1);
  });

  it("puts an achievement under an experience and refuses one with no parent", () => {
    const ctx = createTestContext();

    const achievement = addStoryItem(ctx, { kind: "achievement", parentId: "exp-northwind", data: data("Cut costs 20%"), keywords: [] });

    expect(achievement.parentId).toBe("exp-northwind");
    expect(() => addStoryItem(ctx, { kind: "achievement", parentId: null, data: data("Floating"), keywords: [] })).toThrowError(
      expect.objectContaining({ code: "wrong-parent" }),
    );
    expect(() => addStoryItem(ctx, { kind: "skill", parentId: "exp-northwind", data: data("Go"), keywords: [] })).toThrowError(
      expect.objectContaining({ code: "wrong-parent" }),
    );
  });

  it("sends an edited item back to pending until it is confirmed again", () => {
    const ctx = createTestContext();

    const edited = editStoryItem(ctx, "ach-northwind-latency", { data: data("Cut latency 45% with a cache"), keywords: ["cache"] });

    expect(edited.status).toBe("pending");
    expect(edited.data.text).toBe("Cut latency 45% with a cache");
    expect(confirmStoryItem(ctx, edited.id).status).toBe("confirmed");
  });

  it("confirms and rejects an item", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    const item = addStoryItem(ctx, { kind: "skill", parentId: null, data: data("Rust"), keywords: [] });

    expect(rejectStoryItem(ctx, item.id).status).toBe("rejected");
    expect(confirmStoryItem(ctx, item.id).status).toBe("confirmed");
  });

  it("keeps the master resume in step with Your story once setup is done", () => {
    const ctx = createTestContext();
    const masterBullets = (): string[] =>
      (getMasterResume(ctx.db)?.body.sections.experience ?? []).flatMap((entry) => entry.bullets.map((bullet) => bullet.src));

    const edited = editStoryItem(ctx, "ach-northwind-latency", { data: data("Cut latency 45% with a cache"), keywords: [] });
    expect(masterBullets()).not.toContain(edited.id); // waiting again, so not on any resume

    confirmStoryItem(ctx, edited.id);
    expect(masterBullets()).toContain(edited.id); // confirmed later in Profile, and back on the master
  });

  it("leaves out a job together with its lines", () => {
    const ctx = createTestContext();
    const lines = listStory(ctx).filter((item) => item.parentId === "exp-northwind").map((item) => item.id);

    const leftOut = rejectStoryItems(ctx, ["exp-northwind"]);

    expect(leftOut.map((item) => item.id).sort()).toEqual(["exp-northwind", ...lines].sort());
    expect(leftOut.every((item) => item.status === "rejected")).toBe(true);
  });

  it("does not report a line that was already left out, so Undo can't bring back an older choice", () => {
    const ctx = createTestContext();
    rejectStoryItem(ctx, "ach-northwind-latency");

    const leftOut = rejectStoryItems(ctx, ["exp-northwind"]);

    expect(leftOut.map((item) => item.id)).not.toContain("ach-northwind-latency");
  });

  it("brings items back as they were", () => {
    const ctx = createTestContext();
    rejectStoryItems(ctx, ["ach-northwind-latency", "ach-northwind-tracking-api"]);

    const back = restoreStoryItems(ctx, [
      { id: "ach-northwind-latency", status: "confirmed" },
      { id: "ach-northwind-tracking-api", status: "pending" },
    ]);

    expect(back.map((item) => [item.id, item.status])).toEqual([["ach-northwind-latency", "confirmed"], ["ach-northwind-tracking-api", "pending"]]);
  });

  it("brings back the job of a line whose job was left out", () => {
    const ctx = createTestContext();
    rejectStoryItems(ctx, ["exp-northwind"]);

    const back = restoreStoryItems(ctx, [{ id: "ach-northwind-latency", status: "pending" }]);

    expect(back.map((item) => [item.id, item.status])).toEqual([["exp-northwind", "pending"], ["ach-northwind-latency", "pending"]]);
  });

  it("brings that job back as waiting, because the person only vouched for the line", () => {
    const ctx = createTestContext();
    rejectStoryItems(ctx, ["exp-northwind"]);

    const back = restoreStoryItems(ctx, [{ id: "ach-northwind-latency", status: "confirmed" }]);

    expect(back.map((item) => [item.id, item.status])).toEqual([["exp-northwind", "pending"], ["ach-northwind-latency", "confirmed"]]);
  });

  it("does not count leaving out and bringing back as a change of its words", () => {
    const ctx = createTestContext();
    const before = getStoryItem(ctx.db, "ach-northwind-latency")?.updatedAt;
    advanceTime(ctx, 60_000);

    rejectStoryItems(ctx, ["ach-northwind-latency"]);
    restoreStoryItems(ctx, [{ id: "ach-northwind-latency", status: "pending" }]);

    expect(getStoryItem(ctx.db, "ach-northwind-latency")?.updatedAt).toBe(before);
  });

  it("leaves an item that was never left out as it is", () => {
    const ctx = createTestContext();

    expect(restoreStoryItems(ctx, [{ id: "ach-northwind-latency", status: "pending" }])).toEqual([]);
    expect(getStoryItem(ctx.db, "ach-northwind-latency")?.status).toBe("confirmed");
  });

  it("puts a line that is brought back on the main resume again", () => {
    const ctx = createTestContext();
    const masterBullets = (): string[] =>
      (getMasterResume(ctx.db)?.body.sections.experience ?? []).flatMap((entry) => entry.bullets.map((bullet) => bullet.src));
    rejectStoryItems(ctx, ["ach-northwind-latency"]);
    expect(masterBullets()).not.toContain("ach-northwind-latency");

    restoreStoryItems(ctx, [{ id: "ach-northwind-latency", status: "confirmed" }]);

    expect(masterBullets()).toContain("ach-northwind-latency");
  });

  it("says plainly when the item does not exist", () => {
    const ctx = createTestContext();

    expect(() => confirmStoryItem(ctx, "nope")).toThrowError(expect.objectContaining({ code: "not-found" }));
  });
});

describe("proposeStoryItems", () => {
  it("saves pending items and turns tempIds into real ids, parents first", () => {
    const ctx = createTestContext({ withAlexRivera: false });

    const outcome = proposeStoryItems(ctx, [
      proposal({ tempId: "a1", kind: "achievement", parentTempId: "e1", data: data("Built the thing") }),
      proposal({ tempId: "e1", kind: "experience", data: data("Engineer at Acme") }),
    ]);

    expect(outcome.ok).toBe(true);
    const created = outcome.ok ? outcome.value.created : [];
    const idOf = (tempId: string) => created.find((entry) => entry.tempId === tempId)?.id ?? "";
    const achievement = getStoryItem(ctx.db, idOf("a1"));
    expect(achievement).toMatchObject({ status: "pending", parentId: idOf("e1"), kind: "achievement" });
    expect(listStoryItems(ctx.db).every((item) => item.status === "pending")).toBe(true);
  });

  it("returns every problem at once and saves nothing", () => {
    const ctx = createTestContext({ withAlexRivera: false });

    const outcome = proposeStoryItems(ctx, [
      proposal({ tempId: "x", kind: "skill", parentTempId: "x" }),
      proposal({ tempId: "x", kind: "experience" }),
      proposal({ tempId: "a", kind: "achievement", parentTempId: "missing" }),
    ]);

    const codes = outcome.ok ? [] : outcome.errors.map((error) => error.code);
    expect(codes).toEqual(expect.arrayContaining(["duplicate-temp-id", "wrong-parent"]));
    expect(listStoryItems(ctx.db)).toHaveLength(0);
  });
});

describe("reading a resume again", () => {
  const aJob = proposal({ tempId: "job", kind: "experience", data: { ...data("Ran the shop"), title: "Shift Supervisor", organization: "Harborview", startDate: "2021-03" } });
  const aLine = proposal({ tempId: "line", kind: "achievement", parentTempId: "job", data: data("Trained 20+ new starters") });
  const aSkill = proposal({ tempId: "skill", kind: "skill", data: data("Cash handling") });

  function idOf(ctx: ServerContext, text: string): string {
    const item = listStoryItems(ctx.db).find((candidate) => candidate.data.text === text);
    if (item === undefined) throw new Error(`There is no item "${text}".`);
    return item.id;
  }

  it("adds nothing when the same resume is read twice, whatever was decided about its items", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    proposeStoryItems(ctx, [aJob, aLine, aSkill]);
    confirmStoryItem(ctx, idOf(ctx, "Ran the shop"));
    rejectStoryItem(ctx, idOf(ctx, "Cash handling"));
    const before = listStory(ctx);

    const outcome = proposeStoryItems(ctx, [aJob, aLine, aSkill]);

    expect(outcome.ok).toBe(true);
    expect(listStory(ctx)).toEqual(before); // and the skill the person left out stays out
  });

  it("answers with the id an item already had", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    proposeStoryItems(ctx, [aSkill]);

    expect(proposeStoryItems(ctx, [aSkill])).toMatchObject({ ok: true, value: { created: [{ tempId: "skill", id: idOf(ctx, "Cash handling") }] } });
  });

  it("puts a new line of a known job under that job", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    proposeStoryItems(ctx, [aJob, aLine]);

    proposeStoryItems(ctx, [aJob, proposal({ tempId: "new", kind: "achievement", parentTempId: "job", data: data("Cut shrinkage to 1.8%") })]);

    expect(listStory(ctx)).toHaveLength(3);
    expect(getStoryItem(ctx.db, idOf(ctx, "Cut shrinkage to 1.8%"))?.parentId).toBe(idOf(ctx, "Ran the shop"));
  });

  it("adds no line under a job the person left out", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    proposeStoryItems(ctx, [aJob]);
    rejectStoryItem(ctx, idOf(ctx, "Ran the shop"));

    expect(proposeStoryItems(ctx, [aJob, aLine]).ok).toBe(true);

    expect(listStory(ctx)).toHaveLength(1);
  });

  it("keeps two separate stints with the same title at one company", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    const laterStint = { ...aJob, tempId: "later", data: { ...aJob.data, startDate: "2024-01" } };

    proposeStoryItems(ctx, [aJob, laterStint]);
    proposeStoryItems(ctx, [aJob, laterStint]);

    expect(listStory(ctx).map((item) => item.data.startDate)).toEqual(["2021-03", "2024-01"]);
  });
});
