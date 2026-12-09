// How strong a line of Your story is, judged by plain evidence instead of its place in the uploaded resume:
// an achievement with a number, an ownership verb and named tools says more than one without; a skill that the
// achievements name and the hunt's must-haves ask for matters more than one nobody mentions (a misspelled skill
// is mentioned nowhere). The master resume ranks by these, and setup flags a line that describes the employer
// instead of the person's work.
// Epic #58, root cause 4 (#55): the master was assembled by position. Spec: ARCHITECTURE.md section 6.
import type { StoryItem } from "@jobgoblin/schemas";
import { mentionsTerm } from "./facts";
import { findStrongVerbs } from "./strongVerbs";

const NUMBER_POINTS = 3;
const STRONG_VERB_POINTS = 2;
const TOOL_POINTS_EACH = 1;
const MAX_TOOL_POINTS = 2;
const DEMAND_POINTS_EACH = 1;
const MAX_DEMAND_POINTS = 2;
const STANDOUT_POINTS = 4;
const EMPLOYER_LINE_PENALTY = 4;
const SHORT_LINE_PENALTY = 1;
const SHORT_LINE_CHARACTERS = 40;

// What the hunt has seen jobs ask for: the must-haves of every scored job, repeats included, so a must-have
// that many jobs ask for counts more.
export type Demand = readonly string[];

// Higher is stronger. Only the item's own facts are read, so the score can't be raised by rewording.
export function achievementStrength(item: StoryItem, demand: Demand = []): number {
  const text = item.data.text;
  let score = 0;
  if (item.data.numbers.length > 0 || /\d/.test(text)) score += NUMBER_POINTS;
  if (findStrongVerbs(text).length > 0) score += STRONG_VERB_POINTS;
  score += Math.min(MAX_TOOL_POINTS, item.data.tools.length * TOOL_POINTS_EACH);
  score += Math.min(MAX_DEMAND_POINTS, countDemandMentions(text, item.data.tools, demand) * DEMAND_POINTS_EACH);
  score += standoutPoints(text);
  if (describesEmployerNotWork(text)) score -= EMPLOYER_LINE_PENALTY;
  if (text.trim().length < SHORT_LINE_CHARACTERS) score -= SHORT_LINE_PENALTY;
  return score;
}

// Recognition few people have: a patent, an award, a publication, a first place. A reader looks for these, so a
// line or project that names one ranks high even without a number.
const STANDOUT = /\b(patents?|patented|award(ed|s)?|prizes?|winners?|won (the|a|first|second|third)|first place|1st place|published|publications?|peer[- ]reviewed|fellowship|scholarship)\b/i;

export function standoutPoints(text: string): number {
  return STANDOUT.test(text) ? STANDOUT_POINTS : 0;
}

function countDemandMentions(text: string, tools: readonly string[], demand: Demand): number {
  const distinct = [...new Set(demand)];
  return distinct.filter((mustHave) => mentionsTerm(text, mustHave) || tools.some((tool) => sameTerm(tool, mustHave))).length;
}

// A skill's weight: how many confirmed achievements, projects and jobs name it (as a tool or in their text),
// plus twice how often the hunt's must-haves ask for it.
export function skillWeight(skill: StoryItem, confirmed: readonly StoryItem[], demand: Demand = []): number {
  const name = skill.data.text;
  const named = confirmed.filter(
    (item) => item.kind !== "skill" && (item.data.tools.some((tool) => sameTerm(tool, name)) || mentionsTerm(item.data.text, name)),
  ).length;
  const asked = demand.filter((mustHave) => sameTerm(mustHave, name) || mentionsTerm(mustHave, name)).length;
  return named + 2 * asked;
}

function sameTerm(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

// A resume line about the company, the person's traits or their role rather than what they did: "Experienced
// working in a high-growth fintech company", "Passionate engineer ...". Such a line can't show a hiring manager any work, so
// the master ranks it last and setup flags it for the person to rewrite or drop.
const TRAIT_OPENERS =
  /^(experienced|passionate|results[- ]driven|detail[- ]oriented|self[- ]motivated|motivated|dedicated|hard[- ]?working|compassionate|reliable|energetic|proven|seasoned|skilled|enthusiastic|dynamic)\b/i;
const EMPLOYER_PHRASES =
  /\b(high[- ]growth|fast[- ]growing|fast[- ]paced|leading provider|series [a-e]\b|fortune \d+|well[- ]funded|award[- ]winning)\b/i;
const MEMBERSHIP_OPENERS = /^(worked (at|in|for)|working (at|in|for)|part of|member of|employed (at|by))\b/i;
// A line that names a role instead of work done in it: "Founding engineer, Northwind Logistics · new route planning product".
// A real setup proposed one as an achievement, and it stayed on every tailored resume.
// Any field counts ("Senior nurse, St. Mary's", "Assistant store manager at ..."). The line must open with a rank, and
// the role must end there or be followed by a place, so "Lead teacher training for new staff" is still work.
const RANK = "founding|co-?founding|senior|junior|lead|staff|principal|first|sole|head|chief|deputy|assistant|associate|registered|certified|licensed";
const ROLE =
  "engineer|developer|scientist|designer|architect|hire|member|nurse|teacher|tutor|manager|supervisor|director|coordinator|analyst|" +
  "consultant|accountant|specialist|associate|assistant|administrator|representative|officer|technician|therapist|chef|writer|editor|" +
  "recruiter|lecturer|researcher|advisor|buyer|planner|driver|mechanic|electrician|pharmacist|paralegal|lawyer|attorney";
const NOT_IN_A_ROLE_NAME = "the|a|an|of|for|with|and|to|by|every|each|all|new";
const ROLE_LINE = new RegExp(
  `^(${RANK})\\s+((?!(${NOT_IN_A_ROLE_NAME})\\b)[a-z][a-z/&-]*\\s+){0,3}(${ROLE})\\s*($|[,.;:|·(–—-]|(at|on|of|in|for|with|who)\\b)`,
  "i",
);

// Verbs that don't end in "-ed" and often open a line of real work.
const IRREGULAR_ACTIONS = "taught|sold|ran|wrote|won|grew|cut|made|gave|kept|oversaw|brought|held|set|met|took|spoke|drew";
const OPENS_WITH_ACTION = new RegExp(`^([a-z-]+ed|${IRREGULAR_ACTIONS})\\b`, "i");

// "Treated patients in a fast-paced emergency room" says what was done, though it also describes the employer.
function saysWhatWasDone(text: string): boolean {
  return findStrongVerbs(text).length > 0 || (OPENS_WITH_ACTION.test(text) && !MEMBERSHIP_OPENERS.test(text));
}

export function describesEmployerNotWork(text: string): boolean {
  const trimmed = text.trim();
  if (TRAIT_OPENERS.test(trimmed)) return true;
  if (EMPLOYER_PHRASES.test(trimmed) && !saysWhatWasDone(trimmed) && !/\d/.test(trimmed)) return true;
  if (ROLE_LINE.test(trimmed) && !/\d/.test(trimmed)) return true;
  return MEMBERSHIP_OPENERS.test(trimmed) && !/\d/.test(trimmed);
}
