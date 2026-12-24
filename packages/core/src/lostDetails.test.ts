import { describe, expect, it } from "vitest";
import type { ResumeBody } from "@jobgoblin/schemas";
import { describeLostDetail, findLostDetails } from "./lostDetails";
import { aConfirmedAchievement, aStoryItem } from "./testing/alexRivera";

const job = aStoryItem({ id: "job", kind: "experience", data: { text: "Engineer at Acme" } });
const scaled = aConfirmedAchievement({
  id: "scaled",
  parentId: "job",
  text: "Automated release checks for hundreds of services, cutting failed deploys 40%",
  numbers: ["40%"],
});

function withBullet(text: string): ResumeBody {
  return {
    headline: null,
    sections: { experience: [{ src: "job", bullets: [{ src: "scaled", text }] }], projects: [] },
    skills: [],
    education: [],
  };
}

describe("findLostDetails", () => {
  it("finds a scale phrase and a number that a kept line dropped", () => {
    const lost = findLostDetails(withBullet("Automated release checks for services"), [job, scaled]);

    expect(lost).toEqual([{ path: "sections.experience[0].bullets[0]", itemId: "scaled", lost: ["40%", "hundreds of"] }]);
    expect(describeLostDetail(lost[0] ?? { path: "", itemId: "", lost: [] })).toContain('"hundreds of"');
  });

  it("finds nothing when a reworded line keeps every detail", () => {
    const lost = findLostDetails(withBullet("Cut failed deploys 40% by automating release checks for hundreds of services"), [job, scaled]);

    expect(lost).toEqual([]);
  });
});
