import { describe, expect, it } from "vitest";
import type { Run } from "@jobgoblin/schemas";
import { storyButtonState, storyRunToShow, type StoryButtonInput } from "./storyButton";

const ready: StoryButtonInput = { isUpToDate: true, hasItems: true, isWriting: false, isEditing: false };
const aRun = (overrides: Partial<Run>): Run => ({ id: "run", kind: "story", status: "done", queuedAt: "2026-12-25T09:00:00.000Z", ...overrides }) as Run;

describe("storyButtonState", () => {
  it("is on when the page shows everything there is", () => {
    expect(storyButtonState(ready)).toEqual({ isOn: true, hint: null });
  });

  it("is off while the story or its checks are loading, being read again, or failed", () => {
    expect(storyButtonState({ ...ready, isUpToDate: false })).toEqual({ isOn: false, hint: null });
  });

  it.each([
    [{ isWriting: true }, "writing"],
    [{ isEditing: true }, "editing"],
    [{ hasItems: false }, "empty"],
  ] as const)("is off and says why for %j", (change, hint) => {
    expect(storyButtonState({ ...ready, ...change })).toEqual({ isOn: false, hint });
  });
});

describe("storyRunToShow", () => {
  it("shows a story run while it works, and nothing once it is done", () => {
    expect(storyRunToShow([aRun({ status: "running" })])?.status).toBe("running");
    expect(storyRunToShow([aRun({ status: "done" })])).toBeNull();
  });

  it.each(["failed", "blocked", "interrupted"] as const)("shows a story run that ended as %s, so the person learns why no lines came", (status) => {
    expect(storyRunToShow([aRun({ kind: "setup", status: "done" }), aRun({ status })])?.status).toBe(status);
  });

  it("goes by the newest story run, so an old failure does not stay after a good one", () => {
    const failed = aRun({ id: "old", status: "failed", queuedAt: "2026-12-25T08:00:00.000Z" });

    expect(storyRunToShow([failed, aRun({ id: "new", status: "done" })])).toBeNull();
  });
});
