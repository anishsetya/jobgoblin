import { describe, expect, it } from "vitest";
import { achievementStrength, describesEmployerNotWork, skillWeight } from "./storyStrength";
import { aConfirmedAchievement, aStoryItem } from "./testing/alexRivera";

describe("describesEmployerNotWork", () => {
  it.each([
    "Experienced working in a high-growth fintech company",
    "Passionate engineer who loves clean code",
    "Worked at a Series B startup in the payments space",
    "Part of a fast-paced platform team",
    "Founding engineer, Northwind Logistics · new route planning product for small carriers",
  ])("flags a line about the company, a trait or a role: %s", (text) => {
    expect(describesEmployerNotWork(text)).toBe(true);
  });

  it.each([
    "Built a shipment-tracking API in Python that serves 2M requests a day",
    "Led the migration of 12 services to Kubernetes at a high-growth startup",
    "Worked with 4 teams to move billing onto the new ledger",
    "Wrote the on-call runbooks for the payments team",
    "Founded the platform team and hired its first 4 engineers",
  ])("leaves a line about the person's work alone: %s", (text) => {
    expect(describesEmployerNotWork(text)).toBe(false);
  });
});

describe("achievementStrength", () => {
  it("counts a number, an ownership verb and named tools, and nothing for how the line is placed", () => {
    const plain = aConfirmedAchievement({ id: "a", parentId: "job", text: "Helped the support team with internal tools" });
    const strong = aConfirmedAchievement({ id: "b", parentId: "job", text: "Built a Go service that cut errors 30%", tools: ["Go"], numbers: ["30%"] });

    expect(achievementStrength(strong)).toBeGreaterThan(achievementStrength(plain));
  });

  it("adds a little for a must-have the hunt's jobs ask for", () => {
    const line = aConfirmedAchievement({ id: "a", parentId: "job", text: "Moved the event pipeline onto Kafka", tools: ["Kafka"] });

    expect(achievementStrength(line, ["Kafka"])).toBeGreaterThan(achievementStrength(line, []));
  });
});

describe("skillWeight", () => {
  it("is zero for a skill nothing names, such as a misspelling", () => {
    const misspelled = aStoryItem({ id: "s", kind: "skill", data: { text: "Kubrenetes" } });
    const achievement = aConfirmedAchievement({ id: "a", parentId: "job", text: "Ran the services on Kubernetes", tools: ["Kubernetes"] });

    expect(skillWeight(misspelled, [achievement])).toBe(0);
  });
});
