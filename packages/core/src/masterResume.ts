// The master resume: the default one-page selection from Your story, built by code. Tailoring starts from it,
// and Review shows what a tailored resume changed against it. Only confirmed items are used.
// It is built by merit, not by position (epic #58, #55): achievements and skills are ranked by evidence
// (storyStrength.ts), the person's pins, hides and order are applied, and the page is filled: the strongest
// lines are kept and the weakest dropped until the resume fits on one page, measured by the real template.
// Spec: "Resume pipeline". ARCHITECTURE.md decision D7 and section 6.
import type { MasterPreferences, ResumeBody, ResumeEntry, StoryItem } from "@jobgoblin/schemas";
import { MASTER_ORDER_PROJECTS, MASTER_ORDER_SKILLS } from "@jobgoblin/schemas";
import { achievementStrength, skillWeight, standoutPoints, type Demand } from "./storyStrength";

// Generous caps on what is tried before the page decides; fitting then drops the weakest lines.
export const MASTER_MAX_ACHIEVEMENTS_PER_EXPERIENCE = 10;
export const MASTER_MAX_PROJECTS = 3;
export const MASTER_MAX_ACHIEVEMENTS_PER_PROJECT = 4;
export const MASTER_MAX_SKILLS = 20;
// Never dropped to fit: each job keeps its strongest line, and the skills list keeps this many. A technical
// resume needs its skills line: a real run cut 32 skills to 8 to keep weak bullets.
export const MASTER_MIN_SKILLS = 12;
// A skill nobody's achievements name may still be real (the resume lists it under a heading), and a skill
// costs a few words where a bullet costs a line or two, so it competes with weak bullets instead of going first.
const SKILL_DROP_BONUS = 2;
// Bullets of the third job and older count a little less, so a full page leans to recent work.
const OLDER_EXPERIENCE_PENALTY = 1;
const OLDER_EXPERIENCE_FROM_INDEX = 2;

export type MasterOptions = { preferences?: MasterPreferences; demand?: Demand };

// Lays a resume out and says where it ends (packages/render measureResume, passed in by the server).
export type MeasurePage = (body: ResumeBody) => { pages: number; pageFill: number };

const NO_PREFERENCES: MasterPreferences = { pinned: [], hidden: [], order: {} };

// The master with every candidate line, up to the caps, best first. Without a measure this is the master.
export function buildMasterResume(storyItems: readonly StoryItem[], options: MasterOptions = {}): ResumeBody {
  return buildCandidate(storyItems, options).body;
}

// The master filled to one page: the fewest of the weakest lines are dropped so it fits. A pinned line is
// never dropped; if the pinned lines alone overflow, the page check of a tailored draft will say so.
export function fitMasterToPage(storyItems: readonly StoryItem[], options: MasterOptions, measure: MeasurePage): ResumeBody {
  const { body, dropOrder, pinned } = buildCandidate(storyItems, options);
  if (measure(body).pages <= 1) return body;

  // Dropping more never makes the page longer, so the smallest number of drops that fits is found by halving.
  let fewestThatFit = dropOrder.length;
  let low = 1;
  let high = dropOrder.length;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (measure(withoutParts(body, dropOrder.slice(0, middle), pinned)).pages <= 1) {
      fewestThatFit = middle;
      high = middle - 1;
    } else {
      low = middle + 1;
    }
  }
  return withoutParts(body, dropOrder.slice(0, fewestThatFit), pinned);
}

// ---------------------------------------------------------------------------------------------
// The candidate: every line that may go on the master, and the order to drop them in
// ---------------------------------------------------------------------------------------------

type DroppablePart = { id: string; value: number; position: number };
type Candidate = { body: ResumeBody; dropOrder: string[]; pinned: ReadonlySet<string> };

function buildCandidate(storyItems: readonly StoryItem[], options: MasterOptions): Candidate {
  const preferences = options.preferences ?? NO_PREFERENCES;
  const demand = options.demand ?? [];
  const hidden = new Set(preferences.hidden);
  const pinned = new Set(preferences.pinned);
  const confirmed = storyItems.filter((item) => item.status === "confirmed" && !hidden.has(item.id));
  const ofKind = (kind: StoryItem["kind"]): StoryItem[] => confirmed.filter((item) => item.kind === kind);
  const strengthOf = (item: StoryItem): number => achievementStrength(item, demand);

  const droppable: DroppablePart[] = [];
  let position = 0;

  const experiences = newestFirst(ofKind("experience")).map((experience, index) => {
    const achievements = rankAchievements(experience, confirmed, preferences, strengthOf).slice(0, MASTER_MAX_ACHIEVEMENTS_PER_EXPERIENCE);
    const penalty = index >= OLDER_EXPERIENCE_FROM_INDEX ? OLDER_EXPERIENCE_PENALTY : 0;
    // The first line of each job stays, so no job is left as a bare title.
    achievements.slice(1).forEach((item) => {
      if (!pinned.has(item.id)) droppable.push({ id: item.id, value: strengthOf(item) - penalty, position: position++ });
    });
    return entryOf(experience, achievements);
  });

  const projects = rankProjects(ofKind("project"), confirmed, preferences, strengthOf)
    .slice(0, MASTER_MAX_PROJECTS)
    .map((project) => {
      const achievements = rankAchievements(project, confirmed, preferences, strengthOf).slice(0, MASTER_MAX_ACHIEVEMENTS_PER_PROJECT);
      // A project with no line left is dropped with its last one (withoutParts), unless it is pinned. A standout
      // project's lines are kept longer.
      const projectStandout = standoutPoints(`${project.data.title ?? ""} ${project.data.text}`);
      achievements.forEach((item) => {
        if (!pinned.has(item.id)) droppable.push({ id: item.id, value: strengthOf(item) + projectStandout, position: position++ });
      });
      return entryOf(project, achievements);
    });

  const skills = rankSkills(ofKind("skill"), confirmed, preferences, demand).slice(0, MASTER_MAX_SKILLS);
  skills.slice(MASTER_MIN_SKILLS).forEach((skill) => {
    if (!pinned.has(skill.id)) droppable.push({ id: skill.id, value: skillWeight(skill, confirmed, demand) + SKILL_DROP_BONUS, position: position++ });
  });

  const headline = ofKind("headline")[0];
  const summary = ofKind("summary")[0];
  const body: ResumeBody = {
    headline: headline === undefined ? null : { src: headline.id, text: headline.data.text },
    // Only when the person has a summary, so a master without one keeps its shape.
    ...(summary === undefined ? {} : { summary: { src: summary.id, text: summary.data.text } }),
    sections: { experience: experiences, projects },
    skills: skills.map((item) => ({ src: item.id, text: item.data.text })),
    education: newestFirst(ofKind("education")).map((item) => ({ src: item.id })),
  };
  return { body, dropOrder: weakestFirst(droppable).map((part) => part.id), pinned };
}

// Weakest first; between equals, the one lower on the page goes first.
function weakestFirst(parts: readonly DroppablePart[]): DroppablePart[] {
  return [...parts].sort((a, b) => a.value - b.value || b.position - a.position);
}

function entryOf(parent: StoryItem, achievements: readonly StoryItem[]): ResumeEntry {
  return { src: parent.id, bullets: achievements.map((item) => ({ src: item.id, text: item.data.text })) };
}

// The resume without the given lines. A project whose lines were all dropped goes too, unless it is pinned:
// a bare project title says nothing.
function withoutParts(body: ResumeBody, ids: readonly string[], pinned: ReadonlySet<string>): ResumeBody {
  const dropped = new Set(ids);
  const keepBullets = (entry: ResumeEntry): ResumeEntry => ({ ...entry, bullets: entry.bullets.filter((bullet) => !dropped.has(bullet.src)) });
  return {
    ...body,
    sections: {
      experience: body.sections.experience.map(keepBullets),
      projects: body.sections.projects
        .map(keepBullets)
        .filter((entry, index) => entry.bullets.length > 0 || pinned.has(entry.src) || body.sections.projects[index]?.bullets.length === 0),
    },
    skills: body.skills.filter((skill) => !dropped.has(skill.src)),
  };
}

// ---------------------------------------------------------------------------------------------
// Ranking, with the person's own order first
// ---------------------------------------------------------------------------------------------

function rankAchievements(
  parent: StoryItem,
  confirmed: readonly StoryItem[],
  preferences: MasterPreferences,
  strengthOf: (item: StoryItem) => number,
): StoryItem[] {
  const achievements = confirmed.filter((item) => item.kind === "achievement" && item.parentId === parent.id);
  const ranked = stableSortBy(achievements, (item) => -strengthOf(item));
  return withPersonOrderFirst(ranked, preferences.order[parent.id], preferences.pinned);
}

// A project's strength is its strongest achievement's, plus the standout points of the project itself ("Route
// planner · Patent pending"), so a patented or award-winning project isn't the one left off.
function rankProjects(
  projects: readonly StoryItem[],
  confirmed: readonly StoryItem[],
  preferences: MasterPreferences,
  strengthOf: (item: StoryItem) => number,
): StoryItem[] {
  const bestOf = (project: StoryItem): number => {
    const strengths = confirmed.filter((item) => item.kind === "achievement" && item.parentId === project.id).map(strengthOf);
    if (strengths.length === 0) return Number.NEGATIVE_INFINITY;
    return Math.max(...strengths) + standoutPoints(`${project.data.title ?? ""} ${project.data.text}`);
  };
  const ranked = stableSortBy(newestFirst(projects), (project) => -bestOf(project));
  return withPersonOrderFirst(ranked, preferences.order[MASTER_ORDER_PROJECTS], preferences.pinned);
}

function rankSkills(skills: readonly StoryItem[], confirmed: readonly StoryItem[], preferences: MasterPreferences, demand: Demand): StoryItem[] {
  const ranked = stableSortBy(skills, (skill) => -skillWeight(skill, confirmed, demand));
  return withPersonOrderFirst(ranked, preferences.order[MASTER_ORDER_SKILLS], preferences.pinned);
}

// The ids the person put in order come first, in their order; then pinned ones; then the rest as ranked.
function withPersonOrderFirst(ranked: readonly StoryItem[], personOrder: readonly string[] | undefined, pinned: readonly string[]): StoryItem[] {
  const byId = new Map(ranked.map((item) => [item.id, item]));
  const first: StoryItem[] = [];
  for (const id of [...(personOrder ?? []), ...pinned]) {
    const item = byId.get(id);
    if (item !== undefined && !first.includes(item)) first.push(item);
  }
  return [...first, ...ranked.filter((item) => !first.includes(item))];
}

// Array.prototype.sort is stable, so equal keys keep Your story's order.
function stableSortBy<T>(items: readonly T[], key: (item: T) => number): T[] {
  return [...items].sort((a, b) => key(a) - key(b));
}

// Sorts by when the item ended (still going, "Present", is newest), then by when it started.
// Items with the same dates keep their order in Your story.
function newestFirst(items: readonly StoryItem[]): StoryItem[] {
  return [...items].sort((a, b) => {
    const byEnd = compareText(endKey(b), endKey(a));
    return byEnd !== 0 ? byEnd : compareText(b.data.startDate ?? "", a.data.startDate ?? "");
  });
}

// Dates are "YYYY-MM" or "YYYY", which sort correctly as text. "Present" sorts after every year.
function endKey(item: StoryItem): string {
  const end = item.data.endDate ?? item.data.startDate ?? "";
  return end === "Present" ? "9999-99" : end;
}

function compareText(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
