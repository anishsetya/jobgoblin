import { describe, expect, it } from "vitest";
import { RUN_KIND_SETTINGS } from "@jobgoblin/schemas";
import { settingsForRun, subagentsForRun } from "./runSettings";

describe("settingsForRun", () => {
  it("gives a tailor run the Agent tool and the reviewer only when the person turned the reviewer on (#57)", () => {
    const reviewed = { kind: "tailor" as const, input: { reviewDrafts: true } };
    const plain = { kind: "tailor" as const, input: {} };

    expect(settingsForRun(reviewed).builtInTools).toEqual(["Agent"]);
    expect(subagentsForRun(reviewed)).toEqual(["resume-reviewer"]);
    expect(settingsForRun(plain)).toBe(RUN_KIND_SETTINGS.tailor);
    expect(subagentsForRun(plain)).toEqual([]);
  });

  it("keeps the hunt's screener and every other kind as its fixed settings say", () => {
    expect(subagentsForRun({ kind: "hunt", input: {} })).toEqual(["screener"]);
    expect(settingsForRun({ kind: "story", input: { reviewDrafts: true } })).toBe(RUN_KIND_SETTINGS.story);
  });
});
