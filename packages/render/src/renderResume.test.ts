// Tests of the whole render path: view model -> Typst template -> PDF -> read back with pdf.js.
// They render real PDFs (about 100 ms each) and check what a reader of the PDF would see.
// Spec: ARCHITECTURE.md section 15 (render tests).
import { describe, expect, it } from "vitest";
import type { ResumeBody, StoryItem } from "@jobgoblin/schemas";
import { TEMPLATE_VERSION, createResumeRenderer, defaultTemplatesDir, readPdf } from "./index";
import { buildFullBody, loadAlexRivera } from "./testSupport";
import { withOpenPdf } from "./withOpenPdf";

const VERSION_ID = `r-${"ab".repeat(32)}`;
const renderer = createResumeRenderer({ templatesDir: defaultTemplatesDir() });
const alex = loadAlexRivera();

function anAlexResume(overrides: { body?: ResumeBody; storyItems?: StoryItem[] } = {}) {
  const storyItems = overrides.storyItems ?? alex.storyItems;
  return {
    header: alex.header,
    body: overrides.body ?? buildFullBody(storyItems),
    storyItems,
    versionId: VERSION_ID,
  };
}

// Line breaks and spacing in extracted text depend on layout, so compare with all whitespace removed.
function withoutWhitespace(text: string): string {
  return text.replace(/\s+/g, "");
}

function allBulletTexts(body: ResumeBody): string[] {
  const entries = [...body.sections.experience, ...body.sections.projects];
  return entries.flatMap((entry) => entry.bullets.map((bullet) => bullet.text));
}

function withLongDegree(): StoryItem[] {
  const title = "Bachelor of Science in Computer Science with a minor in Artificial Intelligence and Machine Learning";
  return alex.storyItems.map((item) => (item.kind === "education" ? { ...item, data: { ...item.data, title } } : item));
}

async function readKeywords(pdf: Uint8Array): Promise<string | undefined> {
  return withOpenPdf(pdf, async (document) => {
    const { info } = await document.getMetadata();
    return "Keywords" in info && typeof info.Keywords === "string" ? info.Keywords : undefined;
  });
}

describe("renderResumePdf", () => {
  it("renders the demo resume as exactly one page with the name and every bullet", async () => {
    const input = anAlexResume();

    const pdf = await renderer.renderResumePdf(input);
    const { pages, text } = await readPdf(pdf);

    expect(pages).toBe(1);
    expect(withoutWhitespace(text)).toContain(withoutWhitespace("Alex Rivera"));
    for (const bulletText of allBulletTexts(input.body)) {
      expect(withoutWhitespace(text)).toContain(withoutWhitespace(bulletText));
    }
  });

  it("prints company, title, location and dates from the cited story items", async () => {
    const pdf = await renderer.renderResumePdf(anAlexResume());

    const { text } = await readPdf(pdf);

    expect(text).toContain("Northwind Logistics");
    expect(text).toContain("Software Engineer");
    expect(text).toContain("Jun 2024 \u2013 Present");
    expect(text).toContain("State University");
    expect(text).toContain("Aug 2020 \u2013 May 2024");
  });

  it("prints the contact line with the email and links from the header", async () => {
    const pdf = await renderer.renderResumePdf(anAlexResume());

    const { text } = await readPdf(pdf);

    expect(text).toContain("alex.rivera@example.com");
    expect(text).toContain("+1 555 0100");
    expect(text).toContain("github.com/alexrivera-example");
  });

  it("reads an oversized resume back as two or more pages", async () => {
    const body = buildFullBody(alex.storyItems);
    const firstEntry = body.sections.experience[0];
    const aBullet = firstEntry?.bullets[0];
    if (firstEntry === undefined || aBullet === undefined) throw new Error("The demo resume needs an experience bullet.");
    const oversized: ResumeBody = {
      ...body,
      sections: {
        ...body.sections,
        experience: [{ ...firstEntry, bullets: Array.from({ length: 45 }, () => aBullet) }],
      },
    };

    const pdf = await renderer.renderResumePdf(anAlexResume({ body: oversized }));
    const { pages } = await readPdf(pdf);

    expect(pages).toBeGreaterThanOrEqual(2);
  });

  it("puts the version id in the PDF's Keywords property", async () => {
    const pdf = await renderer.renderResumePdf(anAlexResume());

    const keywords = await readKeywords(pdf);

    expect(keywords).toBe(VERSION_ID);
  });

  it("produces the same bytes every time for the same resume", async () => {
    const first = await renderer.renderResumePdf(anAlexResume());
    const second = await renderer.renderResumePdf(anAlexResume());

    expect(Buffer.compare(first, second)).toBe(0);
  });

  it("prints Typst special characters literally", async () => {
    const hostileText = "Saved $5 on C# and F# *bold* _under_ ask@example.com <tag> back\\slash 50% a~b -- [x] {y}";
    const storyItems = alex.storyItems.map((item) =>
      item.id === "ach-northwind-latency" ? { ...item, data: { ...item.data, text: hostileText } } : item,
    );
    const body = buildFullBody(storyItems);

    const pdf = await renderer.renderResumePdf(anAlexResume({ body, storyItems }));
    const { pages, text } = await readPdf(pdf);

    expect(pages).toBe(1);
    expect(withoutWhitespace(text)).toContain(withoutWhitespace(hostileText));
  });

  it("does not run Typst code or markup hidden in resume text", async () => {
    const attack = '#panic("boom") $ x^2 $ ] #set page(paper: "a4") #import "x.typ": * /* #show: none */ `raw`';
    const storyItems = alex.storyItems.map((item) =>
      item.id === "exp-northwind" ? { ...item, data: { ...item.data, organization: attack } } : item,
    );

    const pdf = await renderer.renderResumePdf(anAlexResume({ storyItems }));
    const { pages, text } = await readPdf(pdf);

    expect(pages).toBe(1);
    expect(withoutWhitespace(text)).toContain(withoutWhitespace(attack));
  });

  it("refuses to render a resume that cites a story item that was not given", async () => {
    const body = buildFullBody(alex.storyItems);
    const storyItemsWithoutNorthwind = alex.storyItems.filter((item) => item.id !== "exp-northwind");

    const render = renderer.renderResumePdf({ ...anAlexResume({ body }), storyItems: storyItemsWithoutNorthwind });

    await expect(render).rejects.toThrow(/exp-northwind/);
  });
});

describe("template t2 layout (#56)", () => {
  const LONG_DEGREE = "Bachelor of Science in Computer Science with a minor in Artificial Intelligence and Machine Learning";

  function withEducationTitle(title: string): StoryItem[] {
    return alex.storyItems.map((item) => (item.kind === "education" ? { ...item, data: { ...item.data, title } } : item));
  }

  function withSkillGroups(groupOf: (skill: string) => string | undefined): StoryItem[] {
    return alex.storyItems.map((item) => (item.kind === "skill" ? { ...item, data: { ...item.data, category: groupOf(item.data.text) } } : item));
  }

  it("prints a long degree on a line of its own, never wrapped beside the date", async () => {
    const pdf = await renderer.renderResumePdf(anAlexResume({ storyItems: withEducationTitle(LONG_DEGREE) }));

    const { text } = await readPdf(pdf);

    const degreeLine = text.split("\n").find((line) => line.includes("Bachelor of Science"));
    expect(degreeLine?.trim()).toBe(LONG_DEGREE);
  });

  it("keeps a short degree beside its date, as before", async () => {
    const pdf = await renderer.renderResumePdf(anAlexResume({ storyItems: withEducationTitle("B.S. Computer Science") }));

    const { text } = await readPdf(pdf);

    const degreeLine = text.split("\n").find((line) => line.includes("B.S. Computer Science"));
    expect(degreeLine).toMatch(/20\d\d/);
  });

  it("prints one line per skill group when skills have groups", async () => {
    const languages = new Set(["Python", "TypeScript", "Go"]);
    const storyItems = withSkillGroups((skill) => (languages.has(skill) ? "Languages" : "Tools"));

    const { text } = await readPdf(await renderer.renderResumePdf(anAlexResume({ storyItems })));

    expect(text).toMatch(/Languages:\s*Python, TypeScript, Go/);
    expect(text).toMatch(/Tools:/);
  });

  it("prints skills as one list when none has a group", async () => {
    const { text } = await readPdf(await renderer.renderResumePdf(anAlexResume()));

    expect(text).not.toContain("Other:");
    expect(text).toMatch(/Python, /);
  });
});

describe("measureResume", () => {
  it("says how far down the page the demo resume reaches", () => {
    const measure = renderer.measureResume(anAlexResume());

    expect(measure.pages).toBe(1);
    expect(measure.pageFill).toBeGreaterThan(0.3);
    expect(measure.pageFill).toBeLessThan(0.9);
  });

  it("sees a resume that runs onto a second page", () => {
    const body = buildFullBody(alex.storyItems);
    const firstEntry = body.sections.experience[0];
    const aBullet = firstEntry?.bullets[0];
    if (firstEntry === undefined || aBullet === undefined) throw new Error("The demo resume needs an experience bullet.");
    const oversized: ResumeBody = {
      ...body,
      sections: { ...body.sections, experience: [{ ...firstEntry, bullets: Array.from({ length: 45 }, () => aBullet) }] },
    };

    expect(renderer.measureResume(anAlexResume({ body: oversized })).pages).toBeGreaterThanOrEqual(2);
  });

  it("measures a fuller page as fuller", () => {
    const body = buildFullBody(alex.storyItems);
    const firstEntry = body.sections.experience[0];
    const aBullet = firstEntry?.bullets[0];
    if (firstEntry === undefined || aBullet === undefined) throw new Error("The demo resume needs an experience bullet.");
    const longer: ResumeBody = {
      ...body,
      sections: { ...body.sections, experience: [{ ...firstEntry, bullets: [...firstEntry.bullets, aBullet, aBullet] }, ...body.sections.experience.slice(1)] },
    };

    expect(renderer.measureResume(anAlexResume({ body: longer })).pageFill).toBeGreaterThan(renderer.measureResume(anAlexResume()).pageFill);
  });
});

describe("createResumeRenderer", () => {
  it("renders a resume with the template version it was made with", async () => {
    const pdf = await renderer.renderResumePdf({ ...anAlexResume({ storyItems: withLongDegree() }), templateVersion: "t1" });

    const { text } = await readPdf(pdf);

    // t1 put the degree beside its date, where a long one wrapped
    expect(text.split("\n").some((line) => line.trim() === "Bachelor of Science in Computer Science with a minor in Artificial Intelligence and Machine Learning")).toBe(false);
  });

  it("refuses a template version that is not one", async () => {
    await expect(renderer.renderResumePdf({ ...anAlexResume(), templateVersion: "../t1" })).rejects.toThrow(/not a resume template version/);
  });

  it("fails at once when the templates folder has no template for the current version", () => {
    const createWithWrongFolder = () => createResumeRenderer({ templatesDir: "C:\\no\\such\\templates" });

    expect(createWithWrongFolder).toThrow(/resume template was not found/);
  });

  it("uses the template version that goes into every resume version id", () => {
    expect(TEMPLATE_VERSION).toBe("t2");
  });
});
