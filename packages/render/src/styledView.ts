// The view template t3 prints: the person's resume laid out in their own style. It holds the same facts as the
// standard view (resumeView.ts), arranged the way the style says: the sections in the person's order and with their
// titles, dates in their format, each heading's parts in their order, and the key phrases a line marks in bold when
// the person bolds them. The style travels with it, so the template only reads numbers and colors from it.
// Spec: ARCHITECTURE.md section 8.1 (the person's layout).
import type { ResumeEntry, ResumeStyle, SourcedText, StoryItem, StyleSection } from "@jobgoblin/schemas";
import { buildContactItems, type ContactItem } from "./contactLine";
import { formatDateRangeAs } from "./resumeDates";
import { createStoryLookup, groupSkills, type ResumeViewInput, type ViewSkillGroup } from "./resumeView";

// A bullet or the summary as runs of text, each printed plain or bold. The template prints every run's text as a
// plain string (a bold one inside strong()), so no text can become markup. One plain run when the person's layout
// doesn't bold phrases or the line marks none.
export type StyledRun = { text: string; bold: boolean };

// One job, project or school. One row: "lead · leadRest            right". Two rows: lead and right, then
// second and secondRight. `right` and `secondRight` are printed smaller or lighter when the person's are.
export type StyledEntry = {
  lead: string; // bold
  leadRest: string;
  right: string;
  second: string; // italic; empty on one-row headings
  secondRight: string;
  bullets: StyledRun[][];
};

export type StyledSection =
  | { kind: "summary"; title: string; text: StyledRun[] }
  | { kind: "experience" | "projects" | "education"; title: string; entries: StyledEntry[] }
  | { kind: "skills"; title: string; groups: ViewSkillGroup[] };

export type StyledView = {
  versionId: string;
  documentTitle: string;
  fullName: string;
  headline: string | null;
  contact: ContactItem[];
  style: ResumeStyle;
  sections: StyledSection[]; // only sections with something in them, in the person's order
};

const DEFAULT_ORDER: readonly StyleSection[] = ["summary", "experience", "projects", "skills", "education"];
const DEFAULT_TITLES: Record<StyleSection, string> = {
  summary: "Summary",
  experience: "Experience",
  projects: "Projects",
  skills: "Skills",
  education: "Education",
};

export function buildStyledResumeView(input: ResumeViewInput & { style: ResumeStyle }): StyledView {
  const { header, body, style } = input;
  const lookup = createStoryLookup(input.storyItems);
  const dates = (item: StoryItem): string => formatDateRangeAs(item.data.startDate, item.data.endDate, style.dates.format, style.dates.dash);
  const titleOf = (section: StyleSection): string => style.sectionNames[section] ?? DEFAULT_TITLES[section];
  const runs = (line: SourcedText): StyledRun[] => runsOf(line, style.emphasis.boldPhrases);

  const sections: StyledSection[] = [];
  for (const kind of sectionOrder(style.sections)) {
    const title = titleOf(kind);
    if (kind === "summary" && body.summary !== undefined && body.summary !== null) sections.push({ kind, title, text: runs(body.summary) });
    if (kind === "experience" && body.sections.experience.length > 0) {
      sections.push({ kind, title, entries: body.sections.experience.map((entry) => experienceEntry(entry, lookup(entry.src), style, dates, runs)) });
    }
    if (kind === "projects" && body.sections.projects.length > 0) {
      sections.push({ kind, title, entries: body.sections.projects.map((entry) => projectEntry(entry, lookup(entry.src), style, dates, runs)) });
    }
    if (kind === "skills" && body.skills.length > 0) {
      const groups = groupSkills(body.skills.map((skill) => ({ text: skill.text, category: lookup(skill.src).data.category })));
      sections.push({ kind, title, groups });
    }
    if (kind === "education" && body.education.length > 0) {
      sections.push({ kind, title, entries: body.education.map((school) => educationEntry(lookup(school.src), style, dates)) });
    }
  }

  return {
    versionId: input.versionId,
    documentTitle: header.fullName.trim() === "" ? "Resume" : `${header.fullName.trim()} - Resume`,
    fullName: header.fullName.trim(),
    headline: body.headline === null ? null : body.headline.text,
    contact: buildContactItems(header, { locationLast: style.header.locationLast }),
    style,
    sections,
  };
}

// The person's order, with any section their resume didn't have added where it usually goes: a summary first, the
// rest right after the last (in the person's order) of the sections it normally follows.
export function sectionOrder(personal: readonly StyleSection[]): StyleSection[] {
  const order = [...personal];
  for (const section of DEFAULT_ORDER) {
    if (order.includes(section)) continue;
    const earlier = DEFAULT_ORDER.slice(0, DEFAULT_ORDER.indexOf(section));
    const anchor = Math.max(-1, ...earlier.map((other) => order.indexOf(other)));
    order.splice(anchor + 1, 0, section);
  }
  return order;
}

// Splits a line at its bold spans. The truth trace has already checked the spans (inside the text, in whole words,
// not overlapping); one that is still out of range or overlaps an earlier one is skipped here rather than printed.
export function runsOf(line: SourcedText, boldPhrases: boolean): StyledRun[] {
  const spans = boldPhrases ? [...(line.emphasis ?? [])].sort((a, b) => a[0] - b[0]) : [];
  const result: StyledRun[] = [];
  let position = 0;
  for (const [start, end] of spans) {
    if (start < position || end <= start || end > line.text.length) continue;
    if (start > position) result.push({ text: line.text.slice(position, start), bold: false });
    result.push({ text: line.text.slice(start, end), bold: true });
    position = end;
  }
  if (position < line.text.length) result.push({ text: line.text.slice(position), bold: false });
  return result;
}

type Dates = (item: StoryItem) => string;
type Runs = (line: SourcedText) => StyledRun[];

function joinNonEmpty(parts: readonly string[], separator: string): string {
  return parts.map((part) => part.trim()).filter((part) => part !== "").join(separator);
}

// One row: "Title · Company            06/2025 – Present · City". Two rows: company and city, then title and dates.
function experienceEntry(entry: ResumeEntry, item: StoryItem, style: ResumeStyle, dates: Dates, runs: Runs): StyledEntry {
  const organization = item.data.organization ?? "";
  const title = item.data.title ?? "";
  const place = item.data.location ?? "";
  const bullets = entry.bullets.map(runs);
  if (style.entry.rows === "two") {
    return { lead: organization || title || item.data.text, leadRest: "", right: place, second: organization === "" ? "" : title, secondRight: dates(item), bullets };
  }
  return {
    lead: title || organization || item.data.text,
    leadRest: title === "" ? "" : organization,
    right: rightSide(dates(item), place, style),
    second: "",
    secondRight: "",
    bullets,
  };
}

// "Name · what it is            tools". The description is the project's one-line summary from Your story.
function projectEntry(entry: ResumeEntry, item: StoryItem, style: ResumeStyle, dates: Dates, runs: Runs): StyledEntry {
  const name = item.data.title ?? item.data.text;
  const description = item.data.title !== undefined && item.data.text.trim() !== item.data.title.trim() ? item.data.text : "";
  const tools = item.data.tools.join(", ");
  const bullets = entry.bullets.map(runs);
  if (style.entry.rows === "two") return { lead: name, leadRest: description, right: dates(item), second: tools, secondRight: "", bullets };
  return { lead: name, leadRest: description, right: joinNonEmpty([tools, dates(item)], style.entry.separator), second: "", secondRight: "", bullets };
}

function educationEntry(item: StoryItem, style: ResumeStyle, dates: Dates): StyledEntry {
  const school = item.data.organization ?? item.data.text;
  const degree = item.data.title ?? "";
  const place = item.data.location ?? "";
  if (style.entry.rows === "two") return { lead: school, leadRest: "", right: place, second: degree, secondRight: dates(item), bullets: [] };
  return { lead: school, leadRest: degree, right: rightSide(dates(item), place, style), second: "", secondRight: "", bullets: [] };
}

function rightSide(dateRange: string, place: string, style: ResumeStyle): string {
  return joinNonEmpty(style.entry.placeAfterDates ? [dateRange, place] : [place, dateRange], style.entry.separator);
}
