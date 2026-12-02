import { describe, expect, it } from "vitest";
import { ResumeBody } from "@jobgoblin/schemas";
import type { StoryItem } from "@jobgoblin/schemas";
import { MASTER_MIN_SKILLS, buildMasterResume, fitMasterToPage, type MeasurePage } from "./masterResume";
import { traceResume } from "./truthTrace";
import { ALEX, aConfirmedAchievement, aStoryItem, alexRiveraStory } from "./testing/alexRivera";

function withStatus(items: StoryItem[], id: string, status: StoryItem["status"]): StoryItem[] {
  return items.map((item) => (item.id === id ? { ...item, status } : item));
}

describe("buildMasterResume", () => {
  const master = buildMasterResume(alexRiveraStory());

  it("builds a resume the schema accepts and the truth trace passes", () => {
    expect(ResumeBody.safeParse(master).success).toBe(true);
    expect(traceResume(master, alexRiveraStory())).toEqual([]);
  });

  it("uses the first confirmed headline", () => {
    expect(master.headline).toEqual({
      src: ALEX.headline,
      text: "Backend engineer who builds reliable APIs and the platforms they run on",
    });
  });

  it("lists experiences newest first, whatever order Your story holds them in", () => {
    const northwindFirst = alexRiveraStory();
    const northwindLast = [...northwindFirst.filter((item) => item.id !== ALEX.northwind), ...northwindFirst.filter((item) => item.id === ALEX.northwind)];

    const result = buildMasterResume(northwindLast);

    expect(result.sections.experience.map((entry) => entry.src)).toEqual([ALEX.northwind, ALEX.contoso]);
  });

  it("puts a job that is still going ahead of a newer-starting job that has ended", () => {
    const story = [
      aStoryItem({ id: "ended", kind: "experience", data: { text: "x", startDate: "2025-01", endDate: "2025-03" } }),
      aStoryItem({ id: "current", kind: "experience", data: { text: "x", startDate: "2020-01", endDate: "Present" } }),
    ];

    expect(buildMasterResume(story).sections.experience.map((entry) => entry.src)).toEqual(["current", "ended"]);
  });

  it("gives each experience its own achievements, strongest first", () => {
    const northwind = master.sections.experience[0];

    expect(new Set(northwind?.bullets.map((bullet) => bullet.src))).toEqual(new Set([ALEX.api, ALEX.latency, ALEX.kubernetes, ALEX.onCall]));
    expect(master.sections.experience[1]?.bullets.map((bullet) => bullet.src).sort()).toEqual(
      [ALEX.typescriptService, ALEX.integrationTests].sort(),
    );
  });

  it("puts an achievement with a number, an ownership verb and tools ahead of a plain one, whatever Your story's order", () => {
    const story = [
      aStoryItem({ id: "job", kind: "experience", data: { text: "Engineer at Acme", startDate: "2024", endDate: "Present" } }),
      aConfirmedAchievement({ id: "plain", parentId: "job", text: "Worked on internal tools for the support team" }),
      aConfirmedAchievement({ id: "strong", parentId: "job", text: "Built a billing service in Go that cut invoice errors 30%", tools: ["Go"], numbers: ["30%"] }),
    ];

    expect(buildMasterResume(story).sections.experience[0]?.bullets.map((bullet) => bullet.src)).toEqual(["strong", "plain"]);
  });

  it("ranks a line that describes the employer, not the person's work, last", () => {
    const story = [
      aStoryItem({ id: "job", kind: "experience", data: { text: "Engineer at Acme", startDate: "2024", endDate: "Present" } }),
      aConfirmedAchievement({ id: "company", parentId: "job", text: "Experienced working in a high-growth fintech company" }),
      aConfirmedAchievement({ id: "work", parentId: "job", text: "Wrote the reconciliation job that matches payouts to ledger entries" }),
    ];

    expect(buildMasterResume(story).sections.experience[0]?.bullets.map((bullet) => bullet.src)).toEqual(["work", "company"]);
  });

  it("shows a project's strongest bullet even when it is third in Your story (#55)", () => {
    const story = [
      ...alexRiveraStory(),
      aConfirmedAchievement({ id: "ledger-2", parentId: ALEX.ledgerline, text: "Wrote the docs site" }),
      aConfirmedAchievement({ id: "ledger-3", parentId: ALEX.ledgerline, text: "Cut ledger reconciliation cost 60% with batched writes", numbers: ["60%"] }),
      aConfirmedAchievement({ id: "ledger-4", parentId: ALEX.ledgerline, text: "Added a CLI" }),
      aConfirmedAchievement({ id: "ledger-5", parentId: ALEX.ledgerline, text: "Set up CI" }),
    ];

    const ledgerline = buildMasterResume(story).sections.projects.find((entry) => entry.src === ALEX.ledgerline);

    expect(ledgerline?.bullets.map((bullet) => bullet.src)).toContain("ledger-3");
    expect(ledgerline?.bullets.length).toBeLessThanOrEqual(4);
  });

  it("chooses skills the achievements name over a misspelled or unused one (#55)", () => {
    const skills = ["Kubrenetes", "Leaflet.js", "Python", "Docker"].map((text, n) => aStoryItem({ id: `s-${n}`, kind: "skill", data: { text } }));
    const story = [
      aStoryItem({ id: "job", kind: "experience", data: { text: "Engineer", startDate: "2024", endDate: "Present" } }),
      aConfirmedAchievement({ id: "a", parentId: "job", text: "Packaged the Python services with Docker", tools: ["Python", "Docker"] }),
      ...skills,
    ];

    const result = buildMasterResume(story).skills.map((skill) => skill.text);

    expect(result.slice(0, 2).sort()).toEqual(["Docker", "Python"]);
  });

  it("weighs a skill the hunt's jobs ask for above one they don't", () => {
    const skills = ["Ruby", "Kafka"].map((text, n) => aStoryItem({ id: `s-${n}`, kind: "skill", data: { text } }));

    const result = buildMasterResume(skills, { demand: ["Kafka", "Kafka streaming"] });

    expect(result.skills.map((skill) => skill.text)).toEqual(["Kafka", "Ruby"]);
  });

  it("caps what it tries at 10 achievements per experience, 3 projects with 4 each, and 20 skills", () => {
    const extra = Array.from({ length: 12 }, (_, n) => aConfirmedAchievement({ id: `extra-${n}`, parentId: ALEX.northwind, text: `Extra line ${n}` }));
    const projects = Array.from({ length: 4 }, (_, n) => aStoryItem({ id: `p-${n}`, kind: "project", data: { text: `p${n}`, startDate: `202${n}` } }));
    const projectLines = Array.from({ length: 5 }, (_, n) => aConfirmedAchievement({ id: `pl-${n}`, parentId: "p-3", text: `Did ${n}` }));
    const skills = Array.from({ length: 25 }, (_, n) => aStoryItem({ id: `s-${n}`, kind: "skill", data: { text: `Skill ${n}` } }));

    const result = buildMasterResume([...alexRiveraStory(), ...extra, ...projects, ...projectLines, ...skills]);

    expect(result.sections.experience[0]?.bullets).toHaveLength(10);
    expect(result.sections.projects).toHaveLength(3);
    expect(result.sections.projects.find((entry) => entry.src === "p-3")?.bullets).toHaveLength(4);
    expect(result.skills).toHaveLength(20);
  });

  it("keeps all the education", () => {
    const schools = ["a", "b"].map((id) => aStoryItem({ id: `edu-${id}`, kind: "education", data: { text: id } }));

    expect(buildMasterResume(schools).education).toHaveLength(2);
  });
  it("leaves out anything that is pending or rejected, and the achievements of an experience left out", () => {
    const story = withStatus(withStatus(alexRiveraStory(), ALEX.latency, "pending"), ALEX.contoso, "rejected");

    const result = buildMasterResume(story);

    expect(result.sections.experience.map((entry) => entry.src)).toEqual([ALEX.northwind]);
    expect(result.sections.experience[0]?.bullets.map((bullet) => bullet.src)).not.toContain(ALEX.latency);
  });

  it("uses no headline when none is confirmed", () => {
    const result = buildMasterResume(withStatus(alexRiveraStory(), ALEX.headline, "pending"));

    expect(result.headline).toBeNull();
  });

  it("builds an empty resume from an empty story", () => {
    expect(buildMasterResume([])).toEqual({
      headline: null,
      sections: { experience: [], projects: [] },
      skills: [],
      education: [],
    });
  });
});

describe("the person's preferences (#55)", () => {
  it("never uses a hidden line, on the master or anywhere it is built", () => {
    const result = buildMasterResume(alexRiveraStory(), { preferences: { pinned: [], hidden: [ALEX.onCall, ALEX.skillPython], order: {} } });

    expect(result.sections.experience[0]?.bullets.map((bullet) => bullet.src)).not.toContain(ALEX.onCall);
    expect(result.skills.map((skill) => skill.src)).not.toContain(ALEX.skillPython);
  });

  it("puts lines in the person's order first, then the rest as ranked", () => {
    const order = { [ALEX.northwind]: [ALEX.onCall, ALEX.kubernetes] };

    const result = buildMasterResume(alexRiveraStory(), { preferences: { pinned: [], hidden: [], order } });

    expect(result.sections.experience[0]?.bullets.slice(0, 2).map((bullet) => bullet.src)).toEqual([ALEX.onCall, ALEX.kubernetes]);
  });
});

describe("fitMasterToPage", () => {
  // A stand-in for the template: every bullet and skill takes one line of a 12-line page.
  function measureByLines(linesPerPage: number): MeasurePage {
    return (body) => {
      const bullets = [...body.sections.experience, ...body.sections.projects].reduce((sum, entry) => sum + entry.bullets.length, 0);
      const lines = bullets + body.skills.length;
      return { pages: Math.ceil(lines / linesPerPage) || 1, pageFill: (lines % linesPerPage) / linesPerPage };
    };
  }

  it("keeps everything that fits on one page", () => {
    const fitted = fitMasterToPage(alexRiveraStory(), {}, measureByLines(100));

    expect(fitted).toEqual(buildMasterResume(alexRiveraStory()));
  });

  it("drops the weakest lines until the page fits, keeping each job's strongest line", () => {
    const fitted = fitMasterToPage(alexRiveraStory(), {}, measureByLines(12));
    const lines = [...fitted.sections.experience, ...fitted.sections.projects].reduce((sum, entry) => sum + entry.bullets.length, 0) + fitted.skills.length;

    expect(lines).toBeLessThanOrEqual(12);
    expect(fitted.sections.experience.every((entry) => entry.bullets.length >= 1)).toBe(true);
    expect(fitted.skills.length).toBeGreaterThanOrEqual(Math.min(MASTER_MIN_SKILLS, alexRiveraStory().filter((item) => item.kind === "skill").length));
  });

  it("never drops a pinned line to fit", () => {
    const fitted = fitMasterToPage(alexRiveraStory(), { preferences: { pinned: [ALEX.onCall], hidden: [], order: {} } }, measureByLines(10));

    expect(fitted.sections.experience[0]?.bullets.map((bullet) => bullet.src)).toContain(ALEX.onCall);
  });
});
