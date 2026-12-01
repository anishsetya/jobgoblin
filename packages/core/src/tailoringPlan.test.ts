import { describe, expect, it } from "vitest";
import type { ResumeBody, StoryItem, TailoringPlanContent } from "@jobgoblin/schemas";
import { buildMasterResume } from "./masterResume";
import { checkDraftAgainstPlan, checkTailoringPlan, keywordsRequired, measureKeywordCoverage, requiredBestItems } from "./tailoringPlan";
import { ALEX, alexRiveraStory } from "./testing/alexRivera";

// The master resume code builds from Alex's whole story: every Northwind bullet, the project and the skills.
function alexRiveraMasterBody(): ResumeBody {
  return buildMasterResume(alexRiveraStory());
}

// A plan for a backend job asking for Python, PostgreSQL and Kubernetes, with Rust as an honest gap.
function aPlan(overrides: Partial<TailoringPlanContent> = {}): TailoringPlanContent {
  return {
    mustHaves: ["Python", "PostgreSQL", "Kubernetes", "Rust"],
    covered: [
      { mustHave: "Python", keyword: "Python", itemIds: [ALEX.api] },
      { mustHave: "PostgreSQL", keyword: "PostgreSQL", itemIds: [ALEX.api] },
      { mustHave: "Kubernetes", keyword: "Kubernetes", itemIds: [ALEX.kubernetes] },
    ],
    gaps: ["Rust"],
    bestItemIds: [ALEX.api, ALEX.kubernetes, ALEX.latency, ALEX.ledger],
    angle: "Lead with the API and the platform work.",
    ...overrides,
  };
}

function storyWithoutAchievements(): StoryItem[] {
  return alexRiveraStory().filter((item) => item.kind !== "achievement");
}

function withoutBullet(body: ResumeBody, src: string): ResumeBody {
  const copy = structuredClone(body);
  for (const entry of [...copy.sections.experience, ...copy.sections.projects]) {
    entry.bullets = entry.bullets.filter((bullet) => bullet.src !== src);
  }
  return copy;
}

describe("checkTailoringPlan: the plan against Your story", () => {
  it("accepts a plan whose covered keywords are in the items it cites and whose gaps are really missing", () => {
    expect(checkTailoringPlan(aPlan(), alexRiveraStory())).toEqual([]);
  });

  it("refuses to plan at all when no achievement is confirmed, and says to fail the task", () => {
    const errors = checkTailoringPlan(aPlan(), storyWithoutAchievements());

    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ code: "no-achievements" });
    expect(errors[0]?.message).toContain("complete_task");
  });

  it("refuses a covered keyword that the cited item does not show", () => {
    const plan = aPlan({
      mustHaves: ["Python", "Rust"],
      covered: [
        { mustHave: "Python", keyword: "Python", itemIds: [ALEX.api] },
        { mustHave: "Rust", keyword: "Rust", itemIds: [ALEX.api] },
      ],
      gaps: [],
    });

    expect(checkTailoringPlan(plan, alexRiveraStory())).toEqual([expect.objectContaining({ code: "plan-keyword", path: "covered[1].keyword" })]);
  });

  it("refuses a gap that Your story does show", () => {
    const plan = aPlan({ covered: aPlan().covered.slice(0, 2), gaps: ["Kubernetes", "Rust"] });

    expect(checkTailoringPlan(plan, alexRiveraStory())).toEqual([expect.objectContaining({ code: "plan-gap-in-story", path: "gaps[0]" })]);
  });

  it("refuses a must-have that is neither covered nor a gap", () => {
    const plan = aPlan({ gaps: [] });

    expect(checkTailoringPlan(plan, alexRiveraStory())).toEqual([expect.objectContaining({ code: "plan-unaccounted", path: "mustHaves[3]" })]);
  });

  it("refuses best items that are not confirmed achievements", () => {
    const plan = aPlan({ bestItemIds: [ALEX.api, ALEX.skillPython] });

    expect(checkTailoringPlan(plan, alexRiveraStory())).toEqual([expect.objectContaining({ code: "plan-untraced", path: "bestItemIds[1]" })]);
  });

  it("names the top three best items and three quarters of the covered keywords as the bar", () => {
    expect(requiredBestItems(aPlan())).toEqual([ALEX.api, ALEX.kubernetes, ALEX.latency]);
    expect(keywordsRequired(aPlan())).toBe(3); // ceil(3 * 0.75)
  });
});

describe("checkDraftAgainstPlan: a draft against its plan", () => {
  it("passes the master resume, which shows the best items and every covered keyword", () => {
    expect(checkDraftAgainstPlan(alexRiveraMasterBody(), aPlan(), alexRiveraStory())).toEqual([]);
    expect(measureKeywordCoverage(alexRiveraMasterBody(), aPlan(), alexRiveraStory())).toEqual({ shown: 3, total: 3, missing: [] });
  });

  it("refuses a draft that leaves out one of the plan's top achievements", () => {
    const body = withoutBullet(alexRiveraMasterBody(), ALEX.latency);

    expect(checkDraftAgainstPlan(body, aPlan(), alexRiveraStory())).toEqual([expect.objectContaining({ code: "best-missing" })]);
  });

  it("refuses a draft with too few covered keywords on the page, and names the items that carry them", () => {
    const body = withoutBullet(alexRiveraMasterBody(), ALEX.kubernetes);
    body.skills = body.skills.filter((skill) => skill.text !== "Kubernetes");
    const plan = aPlan({ bestItemIds: [ALEX.api, ALEX.latency] });

    const errors = checkDraftAgainstPlan(body, plan, alexRiveraStory());

    expect(errors).toEqual([expect.objectContaining({ code: "keywords" })]);
    expect(errors[0]?.message).toContain(ALEX.kubernetes);
  });

  it("refuses a draft that names a gap", () => {
    const body = alexRiveraMasterBody();
    body.skills.push({ src: ALEX.skillPython, text: "Rust" });

    expect(checkDraftAgainstPlan(body, aPlan(), alexRiveraStory())).toEqual([expect.objectContaining({ code: "gap-claimed" })]);
  });

  it("refuses a draft with no bullets when Your story has confirmed achievements", () => {
    const body = alexRiveraMasterBody();
    for (const entry of [...body.sections.experience, ...body.sections.projects]) entry.bullets = [];
    const plan = aPlan({ bestItemIds: [] });

    expect(checkDraftAgainstPlan(body, plan, alexRiveraStory())).toEqual([expect.objectContaining({ code: "no-bullets" })]);
  });
});
