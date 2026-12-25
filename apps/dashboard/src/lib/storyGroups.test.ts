import { describe, expect, it } from "vitest";
import type { StoryItem } from "@jobgoblin/schemas";
import { groupStory } from "./storyGroups";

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
