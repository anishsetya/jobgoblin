// The person's own layout (template t3): a resume printed in a style must read back as that same style, so a style
// read from the person's upload really reproduces their page. Fonts bundled with Typst keep these tests the same on
// every computer. Spec: ARCHITECTURE.md section 8.1.
import type { ResumeBody, ResumeEntry, ResumeStyle, SourcedText, StoryItem } from "@jobgoblin/schemas";
import { describe, expect, it } from "vitest";
import { buildContactItems } from "./contactLine";
import { readPageLayout } from "./pdfLayout";
import { createResumeRenderer } from "./renderResume";
import { formatDateRangeAs, formatStoryDateAs } from "./resumeDates";
import { readResumeLook, sectionOf } from "./resumeLook";
import { runsOf, sectionOrder } from "./styledView";
import { defaultTemplatesDir, STYLED_TEMPLATE_VERSION } from "./templates";
import { buildFullBody, loadAlexRivera, readResumeFixture } from "./testSupport";

const renderer = createResumeRenderer({ templatesDir: defaultTemplatesDir() });
const VERSION_ID = `r-${"c".repeat(64)}`;

function aResumeStyle(overrides: Partial<ResumeStyle> = {}): ResumeStyle {
  return {
    paper: "a4",
    margin: { top: 56, bottom: 40, left: 44, right: 40 },
    font: { family: "Libertinus Serif", original: "Libertinus Serif", widthRatio: 1, tracking: 0 },
    size: { name: 22, headline: 11.5, contact: 10, sectionTitle: 11, body: 10.5, detail: 10 },
    color: {
      name: "#1a1a1a",
      headline: "#1f4e79",
      contact: "#333333",
      sectionTitle: "#1f4e79",
      rule: "#1f4e79",
      body: "#1a1a1a",
      detail: "#444444",
      separator: "#999999",
    },
    header: { align: "left", locationLast: true, headlineBold: true, separator: "|" },
    sectionTitle: { uppercase: true, bold: true, rule: true, ruleGap: 5, ruleThickness: 0.75, tracking: 0.08 },
    gap: { afterName: 19.5, afterHeadline: 16.5, afterContact: 22.5, beforeSection: 23, afterSectionTitle: 18.5, line: 14, bullet: 15.5, afterEntryHeading: 15.5, entry: 18.5 },
    bullet: { marker: "•", indent: 0, textIndent: 11 },
    entry: { rows: "one", separator: " · ", placeAfterDates: true },
    dates: { format: "MM/YYYY", dash: "–" },
    skills: { layout: "table", labelWidth: 92 },
    emphasis: { boldPhrases: true },
    sections: ["summary", "experience", "projects", "skills", "education"],
    sectionNames: { summary: "Summary", experience: "Experience", projects: "Projects", skills: "Technical Skills", education: "Education" },
    ...overrides,
  };
}

// Alex Rivera's story with a summary added, and skills in groups, so every part of the layout is printed.
function alexWithSummary(): { header: ReturnType<typeof loadAlexRivera>["header"]; storyItems: StoryItem[]; body: ResumeBody } {
  const { header, storyItems } = loadAlexRivera();
  const now = "2026-01-01T00:00:00.000Z";
  const summary: StoryItem = {
    id: "summary-1",
    kind: "summary",
    parentId: null,
    status: "confirmed",
    data: { text: "Backend engineer who builds reliable APIs and the platforms they run on, from the first design doc to on-call.", tools: [], numbers: [] },
    keywords: [],
    createdAt: now,
    updatedAt: now,
  };
  const grouped = storyItems.map((item, index) => (item.kind === "skill" ? { ...item, data: { ...item.data, category: index % 2 === 0 ? "Languages" : "Platforms" } } : item));
  const items = [...grouped, summary];
  const full = buildFullBody(items);
  const withBoldNumbers = (entries: ResumeEntry[]): ResumeEntry[] => entries.map((entry) => ({ ...entry, bullets: entry.bullets.map(boldFirstNumber) }));
  const sections = { experience: withBoldNumbers(full.sections.experience), projects: withBoldNumbers(full.sections.projects) };
  return { header, storyItems: items, body: { ...full, sections, summary: { src: summary.id, text: summary.data.text } } };
}

// Marks the first number of a bullet ("2M", "40%") bold, as a tailor run does for a person who bolds them.
function boldFirstNumber(bullet: SourcedText): SourcedText {
  const match = /(?<![\w.])\d[\d,.]*[%MKk+]?(?![\w])/.exec(bullet.text);
  return match === null ? bullet : { ...bullet, emphasis: [[match.index, match.index + match[0].length]] };
}

async function renderAndReadBack(style: ResumeStyle): Promise<ResumeStyle> {
  const { header, storyItems, body } = alexWithSummary();
  const pdf = await renderer.renderResumePdf({ header, body, storyItems, versionId: VERSION_ID, templateVersion: STYLED_TEMPLATE_VERSION, style });
  const reading = await renderer.readResumeStyle(pdf);
  if (!reading.ok) throw new Error(reading.reason);
  return reading.style;
}

// Positions are read back from the PDF, so they may differ by a rounding step.
function expectClose(actual: Record<string, number>, expected: Record<string, number>): void {
  for (const [key, value] of Object.entries(expected)) expect(actual[key], key).toBeCloseTo(value, 0);
}

describe("the person's own layout (template t3)", () => {
  it("prints a resume that reads back as the style it was printed in", async () => {
    const style = aResumeStyle();
    const back = await renderAndReadBack(style);

    expect(back.paper).toBe("a4");
    expect(back.font.original).toBe("Libertinus Serif");
    expect(back.size).toEqual(style.size);
    expect(back.color).toEqual(style.color);
    expect(back.header).toEqual(style.header);
    expect(back.sectionTitle.rule).toBe(true);
    expect(back.sectionTitle.ruleThickness).toBeCloseTo(0.75, 1);
    expect(back.sectionTitle.ruleGap).toBeCloseTo(5, 0);
    expect(back.sectionTitle.tracking).toBeCloseTo(0.08, 2);
    expectClose(back.margin, { top: 56, left: 44 });
    expectClose(back.gap, style.gap);
    expect(back.bullet.marker).toBe("•");
    expect(back.bullet.textIndent).toBeCloseTo(11, 0);
    expect(back.entry).toEqual(style.entry);
    expect(back.dates).toEqual(style.dates);
    expect(back.skills.layout).toBe("table");
    expect(back.skills.labelWidth).toBeCloseTo(92, 0);
    expect(back.emphasis).toEqual({ boldPhrases: true });
    expect(back.sections).toEqual(style.sections);
    expect(back.sectionNames).toEqual(style.sectionNames);
  });

  it("reads back a different style too: two-row headings, centered header, no rules, long dates", async () => {
    const style = aResumeStyle({
      paper: "us-letter",
      header: { align: "center", locationLast: false, headlineBold: false, separator: "•" },
      sectionTitle: { uppercase: false, bold: true, rule: false, ruleGap: 4, ruleThickness: 0.6, tracking: 0 },
      entry: { rows: "two", separator: ", ", placeAfterDates: false },
      dates: { format: "Month YYYY", dash: "-" },
      skills: { layout: "inline", labelWidth: 0 },
      emphasis: { boldPhrases: false },
      sections: ["experience", "education", "skills", "projects"],
      sectionNames: { experience: "Work History", education: "Education", skills: "Skills", projects: "Projects" },
    });
    const back = await renderAndReadBack(style);

    expect(back.paper).toBe("us-letter");
    expect(back.header.align).toBe("center");
    expect(back.header.separator).toBe("•");
    expect(back.sectionTitle.uppercase).toBe(false);
    expect(back.sectionTitle.rule).toBe(false);
    expect(back.sectionTitle.tracking).toBe(0);
    expect(back.entry.rows).toBe("two");
    expect(back.dates.format).toBe("Month YYYY");
    expect(back.skills.layout).toBe("inline");
    // The bullets mark numbers bold, but this person doesn't bold phrases, so they print plain and read back so.
    expect(back.emphasis.boldPhrases).toBe(false);
    // The summary the style had no place for goes first; the person's own order follows.
    expect(back.sections).toEqual(["summary", "experience", "education", "skills", "projects"]);
    expect(back.sectionNames.experience).toBe("Work History");
  });

  it("fits Alex Rivera's full story on one page and reports how full it is", () => {
    const { header, storyItems, body } = alexWithSummary();
    const measure = renderer.measureResume({ header, body, storyItems, versionId: VERSION_ID, templateVersion: STYLED_TEMPLATE_VERSION, style: aResumeStyle() });

    expect(measure.pages).toBe(1);
    expect(measure.pageFill).toBeGreaterThan(0.3);
    expect(measure.pageFill).toBeLessThanOrEqual(1);
  });

  it("refuses to print with template t3 when no style is given", async () => {
    const { header, storyItems, body } = alexWithSummary();

    await expect(renderer.renderResumePdf({ header, body, storyItems, versionId: VERSION_ID, templateVersion: STYLED_TEMPLATE_VERSION })).rejects.toThrow(/needs their resume style/);
  });

  it("reads the standard template's demo resume as a one-column layout with its sections", async () => {
    const reading = await renderer.readResumeStyle(readResumeFixture("alex-rivera.pdf"));

    expect(reading.ok).toBe(true);
    if (reading.ok) expect(reading.style.sections).toEqual(expect.arrayContaining(["experience", "education"]));
  });

  it("explains in plain words when a page has no section titles", async () => {
    const page = await readPageLayout(readResumeFixture("alex-rivera.pdf"));
    const withoutTitles = { ...page, lines: page.lines.filter((line) => sectionOf(line.text) === null) };

    expect(readResumeLook(withoutTitles)).toEqual({ ok: false, reason: expect.stringContaining("section titles") });
  });
});

describe("dates in the person's format", () => {
  it.each([
    ["MM/YYYY", "06/2024"],
    ["Mon YYYY", "Jun 2024"],
    ["Month YYYY", "June 2024"],
    ["YYYY-MM", "2024-06"],
    ["YYYY", "2024"],
  ] as const)("prints 2024-06 as %s", (format, printed) => {
    expect(formatStoryDateAs("2024-06", format)).toBe(printed);
  });

  it("prints a year alone and Present unchanged, with the person's dash", () => {
    expect(formatStoryDateAs("2024", "MM/YYYY")).toBe("2024");
    expect(formatDateRangeAs("2025-06", "Present", "MM/YYYY", "–")).toBe("06/2025 – Present");
  });
});

describe("the parts of a styled resume", () => {
  it("adds sections the person's resume didn't have where they usually go", () => {
    expect(sectionOrder(["experience", "education"])).toEqual(["summary", "experience", "projects", "skills", "education"]);
    expect(sectionOrder(["summary", "skills", "experience"])).toEqual(["summary", "skills", "experience", "projects", "education"]);
  });

  it("splits a line at its bold spans, and prints it plain when the person doesn't bold phrases", () => {
    const line: SourcedText = { src: "ach-1", text: "Cut p95 latency 40% with Redis", emphasis: [[25, 30], [16, 19]] };

    expect(runsOf(line, true)).toEqual([
      { text: "Cut p95 latency ", bold: false },
      { text: "40%", bold: true },
      { text: " with ", bold: false },
      { text: "Redis", bold: true },
    ]);
    expect(runsOf(line, false)).toEqual([{ text: line.text, bold: false }]);
    // A span past the end or over an earlier one is skipped rather than printed.
    expect(runsOf({ ...line, emphasis: [[16, 19], [17, 20], [25, 99]] }, true).filter((run) => run.bold)).toEqual([{ text: "40%", bold: true }]);
  });

  it("puts the city last in the contact line when the person's resume does", () => {
    const header = { fullName: "Alex Rivera", email: "alex@example.com", phone: "555 0100", location: "Denver, CO", links: [] };

    expect(buildContactItems(header, { locationLast: true }).map((item) => item.text)).toEqual(["alex@example.com", "555 0100", "Denver, CO"]);
    expect(buildContactItems(header).map((item) => item.text)).toEqual(["Denver, CO", "alex@example.com", "555 0100"]);
  });
});
