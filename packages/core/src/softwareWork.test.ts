import { describe, expect, it } from "vitest";
import { showsSoftwareWork } from "./softwareWork";
import { aConfirmedAchievement, aStoryItem } from "./testing/alexRivera";

function skillsNamed(...names: string[]) {
  return names.map((text, index) => aStoryItem({ id: `skill-${index}`, kind: "skill", data: { text } }));
}

describe("showsSoftwareWork", () => {
  it("is true when skills and achievements name several technologies", () => {
    const achievement = aConfirmedAchievement({ id: "a", parentId: "job", text: "Ran the services on Kubernetes", tools: ["Kubernetes"] });

    expect(showsSoftwareWork([...skillsNamed("Python", "Docker"), achievement])).toBe(true);
  });

  it("is false for a nurse, and for someone who lists one or two technologies", () => {
    expect(showsSoftwareWork(skillsNamed("Triage", "IV therapy", "Epic"))).toBe(false);
    expect(showsSoftwareWork(skillsNamed("Budgeting", "Jira", "SQL"))).toBe(false);
  });

  it("counts a technology once, however often it is named", () => {
    expect(showsSoftwareWork(skillsNamed("SQL", "sql", "SQL "))).toBe(false);
  });
});
