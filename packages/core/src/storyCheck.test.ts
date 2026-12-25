import { describe, expect, it } from "vitest";
import type { StoryItem } from "@jobgoblin/schemas";
import { findStoryChecks, isInSource } from "./storyCheck";

const CREATED = "2026-12-24T09:00:00.000Z";
const LATER = "2026-12-24T09:05:00.000Z";
const ON_CALL_LINE = "Contributed to the on-call rotation and wrote 15 runbooks";

function aWaitingItem(overrides: Partial<Omit<StoryItem, "data">> & { data?: Partial<StoryItem["data"]> } = {}): StoryItem {
  const { data, ...rest } = overrides;
  return {
    id: "item-1",
    kind: "achievement",
    parentId: "job-1",
    status: "pending",
    keywords: [],
    createdAt: CREATED,
    updatedAt: CREATED,
    ...rest,
    data: { text: ON_CALL_LINE, tools: [], numbers: [], ...data },
  };
}

function aWaitingJob(data: Partial<StoryItem["data"]> = {}): StoryItem {
  return aWaitingItem({
    id: "job-1",
    kind: "experience",
    parentId: null,
    data: { text: "A summary in other words", title: "Shift Supervisor", organization: "Harborview", startDate: "2021-03", ...data },
  });
}

describe("isInSource", () => {
  it.each([
    ["Go", "Worked at Google", false],
    ["C", "C++ and C#", false],
    ["C++", "Skills: C++, Rust", true],
    ["Pflege", "Pflegedokumentation", false],
    ["Built the shipment tracker for 40 carriers", "Built the ship-\nment tracker for 40 carriers", true],
    ["Added a read-through cache for orders", "Added a read-\nthrough cache for orders", true],
    ["Cut shrinkage by 31% in one year", "Cut shrinkage by 3.1% in one year", false],
    ["Managed 3-4 people on every late shift", "Managed 34 people on every late shift", false],
    ["Led the move to Kubernetes", "Contributed to the move to Kubernetes", false],
    ["trained “20+” starters", '• Trained "20+"  starters.', true],
    ["", "Anything", true],
    // A part of a word or number says something else.
    ["Led a team of nine people in the shop", "Co-led a team of nine people in the shop", false],
    ["Founded a student robotics club", "Co-founded a student robotics club", false],
    ["5 years of experience in retail stores", "15 years of experience in retail stores", false],
    ["5 years of experience in retail stores", "1.5 years of experience in retail stores", false],
    ["Raised weekly sales in the store by 40", "Raised weekly sales in the store by 40%", false],
    ["Raised weekly sales in the store by 3", "Raised weekly sales in the store by 3.1%", false],
    ["Saved 40 a week on packaging material", "Saved $40 a week on packaging material", false],
    // Marks nobody sees, and dashes with or without spaces.
    ["Pflegedokumentation", "Pflege\u00ADdokumentation", true],
    ["Trained new starters", "Trained new\u200B starters", true],
    ["Shift Supervisor", "Harborview\u2014Shift Supervisor", true],
    ["2018-2021", "2018\u20132021", true],
  ])("%j in %j is %s", (text, source, expected) => {
    expect(isInSource(text, source)).toBe(expected);
  });
});

describe("findStoryChecks", () => {
  it("says nothing about lines copied from the resume", () => {
    expect(findStoryChecks([aWaitingItem()], [`Experience\n${ON_CALL_LINE}.`])).toEqual([]);
  });

  it("flags a reworded line and gives the closest line of the resume", () => {
    const item = aWaitingItem({ data: { text: "Led the on-call rotation and wrote 15 runbooks" } });

    const checks = findStoryChecks([item], [`Built an API for 40 carriers\n${ON_CALL_LINE}`]);

    expect(checks).toEqual([{ itemId: "item-1", reason: "reworded", closestLine: ON_CALL_LINE }]);
  });

  it("gives the closest line without its bullet", () => {
    const item = aWaitingItem({ data: { text: "Led the on-call rotation and wrote 15 runbooks" } });

    expect(findStoryChecks([item], [`  • ${ON_CALL_LINE}`])[0]?.closestLine).toBe(ON_CALL_LINE);
    expect(findStoryChecks([item], [`- ${ON_CALL_LINE}`])[0]?.closestLine).toBe(ON_CALL_LINE);
  });

  it("does not flag a piece of a resume line", () => {
    expect(findStoryChecks([aWaitingItem({ data: { text: "Wrote 15 runbooks" } })], [ON_CALL_LINE])).toEqual([]);
  });

  it("gives no closest line when none shares more than half of the words", () => {
    const item = aWaitingItem({ data: { text: "Won three regional sales awards" } });

    expect(findStoryChecks([item], [ON_CALL_LINE])).toEqual([{ itemId: "item-1", reason: "reworded", closestLine: null }]);
  });

  it("compares a job by its title, organization and place, not by its summary", () => {
    expect(findStoryChecks([aWaitingJob()], ["Harborview, Shift Supervisor, Mar 2021"])).toEqual([]);
    expect(findStoryChecks([aWaitingJob({ title: "Store Manager" })], ["Harborview, Shift Supervisor"])[0]?.reason).toBe("reworded");
  });

  it("reads a place with or without its comma", () => {
    expect(findStoryChecks([aWaitingJob({ location: "Tacoma, WA" })], ["Harborview, Shift Supervisor\nMar 2021, Tacoma WA"])).toEqual([]);
    expect(findStoryChecks([aWaitingJob({ location: "Seattle, WA" })], ["Harborview, Shift Supervisor\nMar 2021, Tacoma WA"])[0]?.reason).toBe("reworded");
  });

  it("flags a job with neither a start nor an end date", () => {
    const undated = aWaitingJob({ startDate: undefined });

    expect(findStoryChecks([undated], ["Harborview, Shift Supervisor"])).toEqual([{ itemId: "job-1", reason: "no-dates", closestLine: null }]);
    expect(findStoryChecks([aWaitingJob({ startDate: undefined, endDate: "2021" })], ["Harborview, Shift Supervisor"])).toEqual([]);
  });

  it("flags any waiting item with a note, and gives that reason first", () => {
    const item = aWaitingItem({ note: "This describes the company, not your work.", data: { text: "Not in the resume at all" } });

    expect(findStoryChecks([item], [ON_CALL_LINE])).toEqual([{ itemId: "item-1", reason: "noted", closestLine: null }]);
  });

  it("skips the comparison for an item changed after it was created", () => {
    const edited = aWaitingItem({ updatedAt: LATER, data: { text: "In the person's own new words" } });

    expect(findStoryChecks([edited], [ON_CALL_LINE])).toEqual([]);
  });

  it("skips confirmed and left-out items", () => {
    const items = (["confirmed", "rejected"] as const).map((status) => aWaitingItem({ id: status, status, data: { text: "Not in the resume" } }));

    expect(findStoryChecks(items, [ON_CALL_LINE])).toEqual([]);
  });

  it("compares nothing when no resume was read", () => {
    expect(findStoryChecks([aWaitingItem({ data: { text: "Typed by hand" } })], [])).toEqual([]);
  });

  it("finds a line in any of the documents", () => {
    expect(findStoryChecks([aWaitingItem()], ["The resume says something else", ON_CALL_LINE])).toEqual([]);
  });
});
