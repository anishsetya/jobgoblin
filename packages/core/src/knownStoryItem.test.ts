import { describe, expect, it } from "vitest";
import type { StoryItem } from "@jobgoblin/schemas";
import { findKnownStoryItem } from "./knownStoryItem";

function anItem(id: string, overrides: Partial<Omit<StoryItem, "id" | "data">> & { data: Partial<StoryItem["data"]> }): StoryItem {
  const { data, ...rest } = overrides;
  return {
    id,
    kind: "experience",
    parentId: null,
    status: "confirmed",
    keywords: [],
    createdAt: "2026-12-24T09:00:00.000Z",
    updatedAt: "2026-12-24T09:00:00.000Z",
    ...rest,
    data: { text: "In any words", tools: [], numbers: [], ...data },
  };
}

const aJob = (id: string, title: string, organization: string, startDate?: string): StoryItem => anItem(id, { data: { title, organization, startDate } });

describe("findKnownStoryItem", () => {
  it("knows a job by its title, organization and start date, whatever its summary says", () => {
    const known = aJob("job-1", "Shift Supervisor", "Harborview Home & Garden", "2021-03");

    expect(findKnownStoryItem(aJob("new", "SHIFT SUPERVISOR", "Harborview  Home & Garden", "2021-03"), [known])).toBe(known);
    expect(findKnownStoryItem(aJob("new", "Shift Supervisor", "Pine Street Grocers", "2021-03"), [known])).toBeNull();
  });

  it("knows a job again after the person changed its title", () => {
    const known = aJob("job-1", "Store Supervisor", "Harborview", "2021-03");

    expect(findKnownStoryItem(aJob("new", "Shift Supervisor", "Harborview", "2021-03"), [known])).toBe(known);
  });

  it("knows a job again after the person added its missing date", () => {
    const known = aJob("job-1", "Shift Supervisor", "Harborview", "2021-03");

    expect(findKnownStoryItem(aJob("new", "Shift Supervisor", "Harborview"), [known])).toBe(known);
  });

  it("keeps two stints at one company with the same title apart", () => {
    const first = aJob("job-1", "Cashier", "Pine Street Grocers", "2018");

    expect(findKnownStoryItem(aJob("new", "Cashier", "Pine Street Grocers", "2022"), [first])).toBeNull();
  });

  it("prefers the job with the same title when two started together", () => {
    const cashier = aJob("job-1", "Cashier", "Pine Street Grocers", "2018");
    const baker = aJob("job-2", "Baker", "Pine Street Grocers", "2018");

    expect(findKnownStoryItem(aJob("new", "Baker", "Pine Street Grocers", "2018"), [cashier, baker])).toBe(baker);
  });

  it("knows a job again when one date has the month and the other only the year", () => {
    const known = aJob("job-1", "Shift Supervisor", "Harborview", "2021");

    expect(findKnownStoryItem(aJob("new", "Shift Supervisor", "Harborview", "2021-03"), [known])).toBe(known);
    expect(findKnownStoryItem(aJob("new", "Shift Supervisor", "Harborview", "2022-03"), [known])).toBeNull();
  });

  it("never takes two items without a name for the same one", () => {
    const unnamed = anItem("project-1", { kind: "project", data: { text: "A ledger library" } });

    expect(findKnownStoryItem({ ...unnamed, data: { ...unnamed.data, text: "A shop scheduler" } }, [unnamed])).toBeNull();
  });

  it("keeps the same line under two different jobs apart", () => {
    const line = anItem("line-1", { kind: "achievement", parentId: "job-1", data: { text: "Trained new starters." } });

    expect(findKnownStoryItem({ kind: "achievement", parentId: "job-1", data: { ...line.data, text: "trained new starters" } }, [line])).toBe(line);
    expect(findKnownStoryItem({ ...line, parentId: "job-2" }, [line])).toBeNull();
  });

  it("knows projects, degrees and skills by what names them, and never mixes kinds", () => {
    const project = anItem("project-1", { kind: "project", data: { title: "Ledgerline" } });
    const degree = anItem("degree-1", { kind: "education", data: { title: "Associate of Arts", organization: "Example College" } });
    const skill = anItem("skill-1", { kind: "skill", data: { text: "Excel" } });
    const existing = [project, degree, skill];

    expect(findKnownStoryItem({ ...project, data: { ...project.data, text: "Another summary" } }, existing)).toBe(project);
    expect(findKnownStoryItem({ ...degree, data: { ...degree.data, organization: "Another College" } }, existing)).toBeNull();
    expect(findKnownStoryItem({ ...skill, data: { ...skill.data, text: "excel" } }, existing)).toBe(skill);
    expect(findKnownStoryItem({ ...skill, kind: "headline" }, existing)).toBeNull();
  });
});
