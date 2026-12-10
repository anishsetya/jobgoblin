// Reads the look of a person's resume from the lines of its first page: page size, margins, sizes, colors, the
// header, section titles and their rules, bullets, how a job's heading is laid out, the date format, the skills
// layout, whether key phrases inside bullets are bold, and the spacing between each kind of line. The text itself is only used to recognise these parts and is
// never kept. A resume this can't read well (two columns, no section titles, no text) gets a plain reason instead,
// and resumes then use the standard layout.
// The font is matched separately (fontMatch.ts), because that needs the Typst compiler.
// Spec: ARCHITECTURE.md section 8.1 (the person's layout).
import type { DateFormat, ResumeStyle, StyleSection } from "@jobgoblin/schemas";
import type { Dot, PageLayout, TextLine, TextPart } from "./pdfLayout";

// A line of the person's text set in their font, for matching the font: how wide their file set it.
export type FontSample = { text: string; size: number; bold: boolean; italic: boolean; width: number };

// `titleSample` is a section title as the file set it, for measuring its letter spacing once the font is chosen.
export type ResumeLookReading =
  | { ok: true; style: ResumeStyle; samples: FontSample[]; titleSample: FontSample; notes: string[] }
  | { ok: false; reason: string };

const SECTION_TITLES: Record<StyleSection, readonly string[]> = {
  summary: ["summary", "professional summary", "profile", "professional profile", "about", "about me", "objective", "career objective", "overview"],
  experience: ["experience", "work experience", "professional experience", "relevant experience", "employment", "employment history", "work history", "career history"],
  projects: ["projects", "personal projects", "selected projects", "key projects", "academic projects", "side projects"],
  skills: ["skills", "technical skills", "core skills", "key skills", "skills and tools", "skills & tools", "competencies", "core competencies", "technologies", "tools"],
  education: ["education", "academic background", "qualifications", "education and certifications", "education & certifications"],
};
const OTHER_TITLE_MAX_LENGTH = 40;
const BULLET_MARKER = /^\s*([•●▪■◦‣○∙·\-–*])\s*/;
const RIGHT_COLUMN_SHARE = 0.5; // a part starting past this share of the text width belongs to the right column
const TWO_COLUMN_LINE_SHARE = 0.25;
const PAPER_SIZES = { a4: 595.3, "us-letter": 612 } as const;
const MIN_SAMPLE_LENGTH = 12;
const MAX_SAMPLES = 80;
const MIN_BOLD_PHRASES = 2;
const MONTHS_SHORT = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const MONTHS_LONG = "january|february|march|april|may|june|july|august|september|october|november|december";

type Kind = "title" | "bullet" | "continuation" | "heading" | "subline" | "text";
type Classified = TextLine & { kind: Kind; section: StyleSection | "other" | "header" };

export function readResumeLook(page: PageLayout): ResumeLookReading {
  if (page.lines.length === 0) return { ok: false, reason: "Your resume's file has no text Jobgoblin can read, so its layout can't be copied." };
  const titles = page.lines.filter((line) => sectionOf(line.text) !== null && looksLikeTitle(line, page.lines));
  if (titles.length < 2) return { ok: false, reason: "Jobgoblin couldn't find your resume's section titles (such as Experience and Education), so its layout can't be copied." };

  const left = Math.min(...page.lines.map((line) => line.x));
  const right = page.width - Math.max(...page.lines.map((line) => line.xEnd));
  const firstTitle = titles[0] as TextLine;
  const header = page.lines.filter((line) => line.y < firstTitle.y);
  const body = page.lines.filter((line) => line.y >= firstTitle.y);
  const bodySize = mostCommon(body.flatMap((line) => line.parts.map((part) => [part.size, part.text.length] as const))) ?? 10;
  if (isTwoColumns(body, titles, left, page.width - right)) {
    return { ok: false, reason: "Your resume has two columns. Jobgoblin copies one-column layouts for now, so resumes use the standard layout." };
  }

  const lines = classify(page.lines, titles, { left, rightEdge: page.width - right, bodySize, dots: page.dots });
  const name = header[0] ?? firstTitle;
  const contact = header.find((line, index) => index > 0 && looksLikeContact(line.text)) ?? null;
  const headline = header.find((line, index) => index > 0 && line !== contact && line.y < (contact?.y ?? firstTitle.y)) ?? null;
  const markers = bulletMarkers(lines, { left, bodySize, dots: page.dots });
  const titleRules = rulesUnderTitles(page, titles);
  const sectionTitle = titles[0] as TextLine;
  const notes = otherSectionNotes(lines);
  const detail = headingDetail(lines, left, page.width - right);
  const contactSeparator = contact?.parts.find((part) => /^[|•·]$/.test(part.text.trim())) ?? null;

  const style: ResumeStyle = {
    paper: nearestPaper(page.width),
    margin: { top: round(name.y), bottom: round(Math.max(left, 28)), left: round(left), right: round(Math.max(right, 18)) },
    font: { family: page.fontFamilies[0] ?? "Libertinus Serif", original: page.fontFamilies[0] ?? "unknown", widthRatio: 1, tracking: 0 },
    size: {
      name: sizeOf(name),
      headline: headline === null ? round(bodySize + 1) : sizeOf(headline),
      contact: contact === null ? bodySize : sizeOf(contact),
      sectionTitle: sizeOf(sectionTitle),
      body: round(bodySize),
      detail: detail === null ? round(bodySize) : round(detail.size),
    },
    color: {
      name: colorOf(name),
      headline: headline === null ? colorOf(name) : colorOf(headline),
      contact: contact === null ? bodyColor(body) : colorOf(contact),
      sectionTitle: colorOf(sectionTitle),
      rule: titleRules.color ?? colorOf(sectionTitle),
      body: bodyColor(body),
      detail: detail?.color ?? bodyColor(body),
      separator: contactSeparator?.color ?? (contact === null ? bodyColor(body) : colorOf(contact)),
    },
    header: {
      align: Math.abs((name.x + name.xEnd) / 2 - page.width / 2) < 12 && name.x > left + 20 ? "center" : "left",
      locationLast: contact === null ? false : locationComesLast(contact.text),
      headlineBold: headline?.parts.every((part) => part.bold) ?? false,
      separator: contactSeparator?.text.trim() ?? "|",
    },
    sectionTitle: {
      uppercase: sectionTitle.text === sectionTitle.text.toUpperCase(),
      bold: sectionTitle.parts.every((part) => part.bold),
      rule: titleRules.found,
      ruleGap: titleRules.gap,
      ruleThickness: titleRules.thickness,
      tracking: 0, // measured with the chosen font (renderResume.ts)
    },
    gap: measureGaps(lines, { name, headline, contact, firstTitle }, bodySize),
    bullet: markers,
    entry: entryLayout(lines),
    dates: dateFormatOf(lines),
    skills: skillsLayout(lines, left),
    emphasis: { boldPhrases: boldsPhrases(lines) },
    sections: uniqueSections(titles),
    sectionNames: sectionNamesOf(titles),
  };
  const titleSample = { text: sectionTitle.text, size: sizeOf(sectionTitle), bold: sectionTitle.parts.every((part) => part.bold), italic: false, width: sectionTitle.xEnd - sectionTitle.x };
  return { ok: true, style, samples: fontSamples(lines, bodySize), titleSample, notes };
}

// ---------------------------------------------------------------------------------------------
// Section titles
// ---------------------------------------------------------------------------------------------

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z& ]/g, "").replace(/\s+/g, " ").trim();
}

export function sectionOf(text: string): StyleSection | null {
  const normalized = normalize(text);
  for (const [section, names] of Object.entries(SECTION_TITLES) as [StyleSection, readonly string[]][]) {
    if (names.includes(normalized)) return section;
  }
  return null;
}

// A title stands alone and stands out: bold, capitals, or larger than the text around it.
function looksLikeTitle(line: TextLine, all: TextLine[]): boolean {
  if (line.text.length > OTHER_TITLE_MAX_LENGTH) return false;
  const typical = mostCommon(all.flatMap((other) => other.parts.map((part) => [part.size, part.text.length] as const))) ?? 10;
  const isBold = line.parts.every((part) => part.bold);
  const isCapitals = line.text === line.text.toUpperCase() && /[A-Z]/.test(line.text);
  const isLarger = (line.parts[0]?.size ?? 0) > typical + 0.4;
  return isBold || isCapitals || isLarger;
}

function uniqueSections(titles: TextLine[]): StyleSection[] {
  const sections: StyleSection[] = [];
  for (const title of titles) {
    const section = sectionOf(title.text);
    if (section !== null && !sections.includes(section)) sections.push(section);
  }
  return sections;
}

function sectionNamesOf(titles: TextLine[]): ResumeStyle["sectionNames"] {
  const names: ResumeStyle["sectionNames"] = {};
  for (const title of titles) {
    const section = sectionOf(title.text);
    if (section !== null && names[section] === undefined) names[section] = titleCase(title.text.trim());
  }
  return names;
}

// "TECHNICAL SKILLS" is kept as "Technical Skills"; the style's `uppercase` says how it prints.
function titleCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/(^|\s|&)([a-z])/g, (_match, before: string, letter: string) => before + letter.toUpperCase());
}

// A section Jobgoblin has no place for yet (Certifications, Awards) is named, so the person knows it won't print.
function otherSectionNotes(lines: Classified[]): string[] {
  const titles = lines.filter((line) => line.kind === "title" && line.section === "other").map((line) => titleCase(line.text));
  return titles.map((title) => `Your resume's "${title}" section has no place in Jobgoblin's resumes yet, so it isn't printed.`);
}

// ---------------------------------------------------------------------------------------------
// Classifying every line
// ---------------------------------------------------------------------------------------------

type Page = { left: number; rightEdge: number; bodySize: number; dots: Dot[] };

function classify(lines: TextLine[], titles: TextLine[], page: Page): Classified[] {
  const titleStyle = titles[0] as TextLine;
  let section: Classified["section"] = "header";
  let previous: Classified | null = null;
  const result: Classified[] = [];
  for (const line of lines) {
    const kind = kindOf(line, previous, section, { ...page, titles, titleStyle });
    if (kind === "title") section = sectionOf(line.text) ?? "other";
    const classified: Classified = { ...line, kind, section: kind === "title" ? section : section };
    result.push(classified);
    previous = classified;
  }
  return result;
}

type ClassifyContext = Page & { titles: TextLine[]; titleStyle: TextLine };

function kindOf(line: TextLine, previous: Classified | null, section: Classified["section"], context: ClassifyContext): Kind {
  if (context.titles.includes(line) || isOtherTitle(line, context.titleStyle)) return "title";
  if (section === "header") return "text";
  if (BULLET_MARKER.test(line.parts[0]?.text ?? "") && (line.parts[0]?.text.trim().length ?? 0) <= 2) return "bullet";
  if (BULLET_MARKER.test(line.text) && /^[•●▪■◦‣○∙]/.test(line.text)) return "bullet";
  if (dotBefore(line, context.dots) !== null) return "bullet";
  const continuesAbove = previous !== null && (previous.kind === "bullet" || previous.kind === "continuation" || previous.kind === "text");
  const hasRightColumn = rightColumnParts(line, context.left, context.rightEdge).length > 0;
  if (hasRightColumn) return "heading";
  if (section === "summary" || section === "skills") return "text";
  if (continuesAbove && line.x > context.left + context.bodySize * 0.8) return "continuation";
  if (line.parts[0]?.bold === true) return "heading";
  if (previous !== null && (previous.kind === "heading" || previous.kind === "subline")) return "subline";
  return continuesAbove ? "continuation" : "text";
}

// A title of a section Jobgoblin doesn't know ("Certifications") looks just like the known ones.
function isOtherTitle(line: TextLine, titleStyle: TextLine): boolean {
  if (line.text.length > OTHER_TITLE_MAX_LENGTH || sectionOf(line.text) !== null) return false;
  const reference = titleStyle.parts[0];
  const part = line.parts[0];
  if (reference === undefined || part === undefined) return false;
  const sameCase = (line.text === line.text.toUpperCase()) === (titleStyle.text === titleStyle.text.toUpperCase());
  return line.parts.length === 1 && Math.abs(part.size - reference.size) < 0.3 && part.bold === reference.bold && part.color === reference.color && sameCase && /^[A-Za-z &]+$/.test(line.text);
}

// A bullet drawn as a dot: a dot just left of the line's start, between its baseline and the top of its letters.
function dotBefore(line: TextLine, dots: Dot[]): Dot | null {
  const size = line.parts[0]?.size ?? 10;
  return dots.find((dot) => dot.x < line.x && line.x - dot.x < size * 2.5 && dot.y <= line.y + 1 && dot.y >= line.y - size) ?? null;
}

function rightColumnParts(line: TextLine, left: number, rightEdge: number): TextPart[] {
  const threshold = left + (rightEdge - left) * RIGHT_COLUMN_SHARE;
  return line.parts.filter((part, index) => {
    if (index === 0 || part.x < threshold) return false;
    const before = line.parts[index - 1] as TextPart;
    return part.x - (before.x + before.width) > part.size * 1.5 && line.xEnd > rightEdge - part.size * 2;
  });
}

function isTwoColumns(body: TextLine[], titles: TextLine[], left: number, rightEdge: number): boolean {
  const width = rightEdge - left;
  const content = body.filter((line) => !titles.includes(line));
  const inSecondColumn = content.filter((line) => line.x > left + width * 0.35 && line.xEnd < rightEdge - width * 0.05);
  return content.length > 0 && inSecondColumn.length / content.length > TWO_COLUMN_LINE_SHARE;
}

// ---------------------------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------------------------

function looksLikeContact(text: string): boolean {
  return /@|\|/.test(text) || /\d{3}[\s-]?\d{3}/.test(text) || /linkedin|github|\.com/i.test(text);
}

function locationComesLast(text: string): boolean {
  const pieces = text.split(/\s*[|•·]\s*/).filter((piece) => piece.trim() !== "");
  const last = pieces[pieces.length - 1] ?? "";
  return !/@|\d|\.|\/|linkedin|github/i.test(last);
}

// ---------------------------------------------------------------------------------------------
// Rules under titles, bullets, entries, dates, skills
// ---------------------------------------------------------------------------------------------

function rulesUnderTitles(page: PageLayout, titles: TextLine[]): { found: boolean; gap: number; thickness: number; color: string | null } {
  const matches = titles
    .map((title) => {
      const next = page.lines.find((line) => line.y > title.y + 1);
      const rule = page.rules.find((candidate) => candidate.y > title.y && candidate.y < (next?.y ?? title.y + 30) && candidate.width > page.width * 0.4);
      return rule === undefined ? null : { gap: rule.y - title.y, thickness: rule.thickness, color: rule.color };
    })
    .filter((match) => match !== null);
  if (matches.length * 2 < titles.length) return { found: false, gap: 4, thickness: 0.6, color: null };
  return {
    found: true,
    gap: round(median(matches.map((match) => match.gap)) ?? 4),
    thickness: round(median(matches.map((match) => match.thickness)) ?? 0.6),
    color: matches[0]?.color ?? null,
  };
}

function bulletMarkers(lines: Classified[], page: Omit<Page, "rightEdge">): ResumeStyle["bullet"] {
  const { left, bodySize } = page;
  const bullets = lines.filter((line) => line.kind === "bullet");
  const first = bullets[0];
  if (first === undefined) return { marker: "•", indent: 0, textIndent: round(bodySize) };
  const dot = dotBefore(first, page.dots);
  if (dot !== null) return { marker: "•", indent: round(Math.max(0, dot.x - left)), textIndent: round(first.x - left) };
  const markerPart = first.parts[0] as TextPart;
  const marker = (BULLET_MARKER.exec(markerPart.text)?.[1] ?? "•").trim() || "•";
  const textPart = markerPart.text.trim().length <= 2 ? first.parts[1] : undefined;
  const continuation = lines.find((line, index) => line.kind === "continuation" && lines[index - 1]?.kind === "bullet");
  const textX = textPart?.x ?? continuation?.x ?? markerPart.x + bodySize;
  return { marker, indent: round(Math.max(0, markerPart.x - left)), textIndent: round(Math.max(0, textX - left)) };
}

function entryLayout(lines: Classified[]): ResumeStyle["entry"] {
  const experience = lines.filter((line) => line.section === "experience" && line.kind === "heading");
  const separator = separatorOf(experience[0]?.text ?? "") ?? " · ";
  const rightTexts = experience.map((line) => line.text);
  const placeAfterDates = rightTexts.some((text) => /\d{4}\s*·\s*[A-Za-z]/.test(text) || /present\s*·\s*[A-Za-z]/i.test(text));
  // Two rows: each job has two heading lines (company, then title), both with something on the right.
  const pairs = experience.filter((line, index) => {
    const next = lines[lines.indexOf(line) + 1];
    return next !== undefined && next.kind === "heading" && next.section === "experience" && index >= 0;
  });
  return { rows: pairs.length * 2 >= experience.length && experience.length > 1 ? "two" : "one", separator, placeAfterDates };
}

// The dates and place at the right of the first job's heading, which are often smaller or lighter.
function headingDetail(lines: Classified[], left: number, rightEdge: number): TextPart | null {
  const heading = lines.find((line) => line.kind === "heading" && line.section === "experience") ?? lines.find((line) => line.kind === "heading");
  if (heading === undefined) return null;
  return rightColumnParts(heading, left, rightEdge)[0] ?? null;
}

function separatorOf(text: string): string | null {
  for (const candidate of [" · ", " | ", " — ", " – ", " - ", ", "]) {
    if (text.includes(candidate)) return candidate;
  }
  return null;
}

function dateFormatOf(lines: Classified[]): ResumeStyle["dates"] {
  const text = lines.filter((line) => line.kind === "heading").map((line) => line.text).join("\n");
  const dash = /\d\s*—\s*[\dA-Za-z]/.test(text) ? "—" : /\d\s*–\s*[\dA-Za-z]/.test(text) ? "–" : /\d\s+-\s+[\dA-Za-z]/.test(text) ? "-" : "–";
  return { format: formatOf(text), dash };
}

function formatOf(text: string): DateFormat {
  if (/\b\d{1,2}\/\d{4}\b/.test(text)) return "MM/YYYY";
  if (new RegExp(`\\b(${MONTHS_LONG})\\s+\\d{4}`, "i").test(text) && !new RegExp(`\\b(${MONTHS_SHORT})\\.?\\s+\\d{4}`, "i").test(text.replace(new RegExp(`\\b(${MONTHS_LONG})`, "gi"), ""))) return "Month YYYY";
  if (new RegExp(`\\b(${MONTHS_SHORT})\\.?\\s+\\d{4}`, "i").test(text)) return "Mon YYYY";
  if (/\b\d{4}-\d{2}\b/.test(text)) return "YYYY-MM";
  return "YYYY";
}

function skillsLayout(lines: Classified[], left: number): ResumeStyle["skills"] {
  const skillLines = lines.filter((line) => line.section === "skills" && line.kind !== "title");
  const labelled = skillLines.filter((line) => line.parts[0]?.bold === true && line.parts.length > 1);
  if (labelled.length === 0) return { layout: "list", labelWidth: 0 };
  const valueStarts = labelled.map((line) => (line.parts.find((part) => !part.bold) ?? (line.parts[1] as TextPart)).x);
  const spread = Math.max(...valueStarts) - Math.min(...valueStarts);
  const labelsEndWithColon = labelled.every((line) => /:\s*$/.test(line.parts[0]?.text ?? ""));
  if (spread < 2 && labelled.length > 1 && !labelsEndWithColon) return { layout: "table", labelWidth: round((median(valueStarts) ?? left) - left) };
  return { layout: "inline", labelWidth: 0 };
}

// Whether the person bolds a few words inside their bullets or summary ("cut latency by 40%" with "40%" bold): bold
// parts on a line of bullet or summary text that also has regular words. A line all in bold (a heading, a skills label
// on its own) doesn't count, and neither does a single bold part, which may be a slip.
function boldsPhrases(lines: Classified[]): boolean {
  const isRunningText = (line: Classified): boolean => line.kind === "bullet" || line.kind === "continuation" || (line.section === "summary" && line.kind === "text");
  const boldParts = lines.filter(isRunningText).flatMap((line) => {
    const words = line.parts.filter((part) => /[A-Za-z0-9]/.test(part.text));
    return words.some((part) => !part.bold) ? words.filter((part) => part.bold) : [];
  });
  return boldParts.length >= MIN_BOLD_PHRASES;
}

// ---------------------------------------------------------------------------------------------
// Spacing, measured baseline to baseline
// ---------------------------------------------------------------------------------------------

type HeaderLines = { name: TextLine; headline: TextLine | null; contact: TextLine | null; firstTitle: TextLine };

function measureGaps(lines: Classified[], header: HeaderLines, bodySize: number): ResumeStyle["gap"] {
  const pairs = lines.slice(1).map((line, index) => ({ before: lines[index] as Classified, after: line, gap: line.y - (lines[index] as Classified).y }));
  const gapsWhere = (test: (before: Classified, after: Classified) => boolean): number | null =>
    median(pairs.filter(({ before, after }) => test(before, after)).map((pair) => pair.gap));
  const isContent = (line: Classified): boolean => line.kind !== "title" && line.section !== "header";
  const isBulletText = (line: Classified): boolean => line.kind === "bullet" || line.kind === "continuation";

  const line = gapsWhere((before, after) => after.kind === "continuation" || (before.section === "summary" && after.section === "summary" && after.kind === "text" && before.kind === "text")) ?? bodySize * 1.3;
  const lastHeader = header.contact ?? header.headline ?? header.name;
  return {
    afterName: round((header.headline ?? header.contact ?? header.firstTitle).y - header.name.y),
    afterHeadline: header.headline === null || header.contact === null ? 0 : round(header.contact.y - header.headline.y),
    afterContact: round(header.firstTitle.y - lastHeader.y),
    beforeSection: round(gapsWhere((before, after) => after.kind === "title" && isContent(before)) ?? bodySize * 2.2),
    afterSectionTitle: round(gapsWhere((before, after) => before.kind === "title" && isContent(after)) ?? bodySize * 1.8),
    line: round(line),
    bullet: round(gapsWhere((before, after) => after.kind === "bullet" && isBulletText(before)) ?? line + 1.5),
    afterEntryHeading: round(gapsWhere((before, after) => (before.kind === "heading" || before.kind === "subline") && after.kind === "bullet") ?? line + 2),
    entry: round(gapsWhere((before, after) => isBulletText(before) && after.kind === "heading") ?? line * 1.6),
  };
}

// ---------------------------------------------------------------------------------------------
// Font samples, colors, small helpers
// ---------------------------------------------------------------------------------------------

function fontSamples(lines: Classified[], bodySize: number): FontSample[] {
  return lines
    .filter((line) => line.section !== "header" && line.kind !== "title")
    .flatMap((line) => line.parts)
    .filter((part) => Math.abs(part.size - bodySize) < 0.3 && part.text.trim().length >= MIN_SAMPLE_LENGTH)
    .slice(0, MAX_SAMPLES)
    .map((part) => ({ text: part.text, size: part.size, bold: part.bold, italic: part.italic, width: part.width }));
}

function sizeOf(line: TextLine): number {
  return round(Math.max(...line.parts.map((part) => part.size)));
}

function colorOf(line: TextLine): string {
  return line.parts[0]?.color ?? "#000000";
}

function bodyColor(lines: TextLine[]): string {
  const counts = new Map<string, number>();
  for (const part of lines.flatMap((line) => line.parts)) counts.set(part.color, (counts.get(part.color) ?? 0) + part.text.length);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#000000";
}

function nearestPaper(width: number): ResumeStyle["paper"] {
  return Math.abs(width - PAPER_SIZES.a4) <= Math.abs(width - PAPER_SIZES["us-letter"]) ? "a4" : "us-letter";
}

// The value with the most weight, such as the font size most characters are set in.
function mostCommon(weighted: readonly (readonly [number, number])[]): number | null {
  const totals = new Map<number, number>();
  for (const [value, weight] of weighted) totals.set(value, (totals.get(value) ?? 0) + weight);
  return [...totals].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] as number) : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
