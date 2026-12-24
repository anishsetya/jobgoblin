// The "view model": everything the template prints, as plain strings, with every decision already made.
// A ResumeBody only says which Your story items were chosen and what each bullet says; this file joins
// it with those items to find each company, title, location and date range. The template then only
// lays text out. Facts like these come from the cited story item, never from the run's text.
// Spec: "Resume pipeline"; ARCHITECTURE.md section 8.1.
import type { ResumeBody, ResumeEntry, ResumeHeader, StoryItem } from "@jobgoblin/schemas";
import { buildContactItems, type ContactItem } from "./contactLine";
import { formatDateRange } from "./resumeDates";

// One experience, project or school, laid out on up to two rows:
//   row 1:  heading (bold) | headingNote (italic)     headingRight
//   row 2:  subheading (italic)                        subheadingRight
// Experience: company / location, then title / dates. Education: school / location, then degree / dates.
// Project: name | tools / dates, and no second row. An empty cell is simply left blank.
export type ViewEntry = {
  heading: string;
  headingNote: string;
  headingRight: string;
  subheading: string;
  subheadingRight: string;
  bullets: string[];
};

// Skills that share a group on the person's resume ("Languages": Go, Python). With no groups at all, one group
// with an empty label, which the template prints as a plain list.
export type ViewSkillGroup = { label: string; skills: string[] };

// The JSON the template receives in `sys.inputs.resume`. templates/t1 and t2/resume.typ read these exact names
// (t1 reads `skills`, t2 reads `skillGroups`).
export type ResumeView = {
  versionId: string; // goes into the PDF's metadata
  documentTitle: string;
  fullName: string;
  contact: ContactItem[];
  headline: string | null;
  summary: string | null; // printed in its own section, above experience
  experience: ViewEntry[];
  projects: ViewEntry[];
  skills: string[];
  skillGroups: ViewSkillGroup[];
  education: ViewEntry[];
};

export type ResumeViewInput = {
  header: ResumeHeader;
  body: ResumeBody;
  storyItems: StoryItem[];
  versionId: string;
};

export function buildResumeView(input: ResumeViewInput): ResumeView {
  const { header, body, versionId } = input;
  const lookup = createStoryLookup(input.storyItems);

  return {
    versionId,
    documentTitle: header.fullName.trim() === "" ? "Resume" : `${header.fullName.trim()} - Resume`,
    fullName: header.fullName.trim(),
    contact: buildContactItems(header),
    headline: body.headline === null ? null : body.headline.text,
    summary: body.summary === undefined || body.summary === null ? null : body.summary.text,
    experience: body.sections.experience.map((entry) => experienceEntry(entry, lookup(entry.src))),
    projects: body.sections.projects.map((entry) => projectEntry(entry, lookup(entry.src))),
    skills: body.skills.map((skill) => skill.text),
    skillGroups: groupSkills(body.skills.map((skill) => ({ text: skill.text, category: lookup(skill.src).data.category }))),
    // Education is copied from Your story by code; the body only says which schools to include.
    education: body.education.map((school) => educationEntry(lookup(school.src))),
  };
}

function experienceEntry(entry: ResumeEntry, item: StoryItem): ViewEntry {
  return {
    heading: item.data.organization ?? item.data.text,
    headingNote: "",
    headingRight: item.data.location ?? "",
    subheading: item.data.title ?? "",
    subheadingRight: formatDateRange(item.data.startDate, item.data.endDate),
    bullets: entry.bullets.map((bullet) => bullet.text),
  };
}

function projectEntry(entry: ResumeEntry, item: StoryItem): ViewEntry {
  return {
    heading: item.data.title ?? item.data.text,
    headingNote: item.data.tools.join(", "),
    headingRight: formatDateRange(item.data.startDate, item.data.endDate),
    subheading: "",
    subheadingRight: "",
    bullets: entry.bullets.map((bullet) => bullet.text),
  };
}

function educationEntry(item: StoryItem): ViewEntry {
  return {
    heading: item.data.organization ?? item.data.text,
    headingNote: "",
    headingRight: item.data.location ?? "",
    subheading: item.data.title ?? "",
    subheadingRight: formatDateRange(item.data.startDate, item.data.endDate),
    bullets: [],
  };
}

// Groups keep the order of their first skill on the resume, and skills keep the resume's order within a group.
// When only some skills have a group, the rest go under "Other", so no skill is printed without a label.
const UNGROUPED_LABEL = "Other";

export function groupSkills(skills: { text: string; category: string | undefined }[]): ViewSkillGroup[] {
  if (skills.length === 0) return [];
  const hasGroups = skills.some((skill) => (skill.category ?? "").trim() !== "");
  if (!hasGroups) return [{ label: "", skills: skills.map((skill) => skill.text) }];

  const groups = new Map<string, string[]>();
  for (const skill of skills) {
    const label = (skill.category ?? "").trim() === "" ? UNGROUPED_LABEL : (skill.category ?? "").trim();
    groups.set(label, [...(groups.get(label) ?? []), skill.text]);
  }
  return [...groups].map(([label, texts]) => ({ label, skills: texts }));
}

// The truth trace has already checked every `src` before a resume is rendered, so a missing item here
// is a programming mistake (the wrong story items were passed in). It throws instead of printing a gap.
export function createStoryLookup(storyItems: StoryItem[]): (id: string) => StoryItem {
  const itemsById = new Map<string, StoryItem>();
  for (const item of storyItems) itemsById.set(item.id, item);

  return (id) => {
    const item = itemsById.get(id);
    if (item === undefined) {
      throw new Error(`Cannot render the resume: it cites "${id}", which is not among the story items given.`);
    }
    return item;
  };
}
