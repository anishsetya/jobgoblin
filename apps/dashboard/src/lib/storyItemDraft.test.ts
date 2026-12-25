import { describe, expect, it } from "vitest";
import i18n from "@/i18n";
import { emptyDraft, readDraft, type StoryItemDraft } from "./storyItemDraft";

const aDraft = (typed: Partial<StoryItemDraft>): StoryItemDraft => ({ ...emptyDraft(), ...typed });

describe("readDraft", () => {
  it.each(["experience", "project", "education"] as const)("needs a title for a new %s", (kind) => {
    expect(readDraft(aDraft({ organization: "Harborview" }), kind, i18n.t)).toEqual({ errors: { title: "Give it a title." } });
  });

  it("writes a job's summary from its title and company when the person gave none", () => {
    const read = readDraft(aDraft({ title: " Shift Supervisor ", organization: "Harborview", startDate: "2021-03" }), "experience", i18n.t);

    expect(read).toEqual({
      data: { text: "Shift Supervisor at Harborview", title: "Shift Supervisor", organization: "Harborview", startDate: "2021-03", tools: [], numbers: [] },
    });
  });

  it("uses the title alone when there is no company, and keeps a summary the person wrote", () => {
    expect(readDraft(aDraft({ title: "Ledgerline" }), "project", i18n.t)).toMatchObject({ data: { text: "Ledgerline" } });
    expect(readDraft(aDraft({ title: "Ledgerline", text: "A ledger library" }), "project", i18n.t)).toMatchObject({ data: { text: "A ledger library" } });
  });

  it.each(["present", "PRESENT", " Present "])("takes %j as an end date", (endDate) => {
    expect(readDraft(aDraft({ title: "Cashier", endDate }), "experience", i18n.t)).toMatchObject({ data: { endDate: "Present" } });
  });

  it("explains a date it can't read, next to its box", () => {
    expect(readDraft(aDraft({ title: "Cashier", startDate: "June 2024" }), "experience", i18n.t)).toEqual({
      errors: { startDate: "Write dates as YYYY-MM or YYYY." },
    });
  });

  it("splits tools and numbers at commas and leaves out empty parts", () => {
    expect(readDraft(aDraft({ text: "Cut costs", tools: "Excel, , SAP", numbers: "20%" }), "achievement", i18n.t)).toMatchObject({
      data: { tools: ["Excel", "SAP"], numbers: ["20%"] },
    });
  });

  it("ignores what was typed in the boxes of another kind", () => {
    const typedAsAJobFirst = aDraft({ title: "Cashier", startDate: "June 2024", text: "Trained new starters" });

    expect(readDraft(typedAsAJobFirst, "achievement", i18n.t)).toEqual({ data: { text: "Trained new starters", tools: [], numbers: [] } });
  });

  it("needs words for a line or a skill", () => {
    expect(readDraft(emptyDraft(), "skill", i18n.t)).toMatchObject({ errors: { text: expect.any(String) } });
  });
});
