import { describe, expect, it } from "vitest";
import type { StoryItem } from "@jobgoblin/schemas";
import { groupStory, itemsInPlace } from "./storyGroups";

function anItem(id: string, overrides: Partial<StoryItem> = {}): StoryItem {
  return {
    id,
    kind: "achievement",
    parentId: "job",
    status: "confirmed",
    data: { text: id, tools: [], numbers: [] },
    keywords: [],
    createdAt: "2026-12-24T09:00:00.000Z",
    updatedAt: "2026-12-24T09:00:00.000Z",
    ...overrides,
  };
}

const job = anItem("job", { kind: "experience", parentId: null });

describe("groupStory", () => {
  it("does not show an item that was left out", () => {
    const [group] = groupStory([job, anItem("kept"), anItem("left-out", { status: "rejected" })]).experiences;

    expect(group?.children.map((item) => item.id)).toEqual(["kept"]);
  });

  it("keeps an item left out on this page in its place, so Undo is where the item was", () => {
    const items = [job, anItem("first"), anItem("left-out", { status: "rejected" }), anItem("last")];

    const [group] = groupStory(items, new Set(["left-out"])).experiences;

    expect(group?.children.map((item) => item.id)).toEqual(["first", "left-out", "last"]);
  });

  it("keeps a job left out on this page in its place, with its lines still under it", () => {
    const items = [{ ...job, status: "rejected" as const }, anItem("line", { status: "rejected" })];

    const grouped = groupStory(items, new Set(["job", "line"]));

    expect(grouped.experiences.map((group) => group.parent.id)).toEqual(["job"]);
    expect(grouped.orphans).toEqual([]);
  });
});

describe("itemsInPlace", () => {
  const suggestion = anItem("better", { status: "pending", editOf: "line" });
  const items = [job, anItem("line"), suggestion];
  const idsOf = (shown: StoryItem[]): string[] => shown.map((item) => item.id);

  it("leaves a suggested change to the lines to check, where it would otherwise look like a copy", () => {
    expect(idsOf(itemsInPlace(items, new Set(["better"]), new Set()))).toEqual(["job", "line"]);
  });

  it("shows a suggested change that needs no look any more, so nothing waits unseen", () => {
    expect(idsOf(itemsInPlace(items, new Set(), new Set()))).toEqual(["job", "line", "better"]);
  });

  it("shows a suggested change left out on this page, so it has its Undo", () => {
    expect(idsOf(itemsInPlace(items, new Set(["better"]), new Set(["better"])))).toEqual(["job", "line", "better"]);
  });
});
