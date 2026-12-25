// Whether Your story shows software work. Jobgoblin is for any field, so advice that only suits software people
// (a GitHub link in the resume header) is given only when their own skills and tools say so.
// Spec: ARCHITECTURE.md section 6.
import type { StoryItem } from "@jobgoblin/schemas";
import { KNOWN_TECHNOLOGIES } from "./knownTechnologies";

// One or two could be anyone: an analyst lists SQL, a project manager lists Jira.
const MIN_TECHNOLOGIES = 3;

const TECHNOLOGY_NAMES: ReadonlySet<string> = new Set(KNOWN_TECHNOLOGIES.map((name) => name.toLowerCase()));

export function showsSoftwareWork(items: readonly StoryItem[]): boolean {
  const named = items.flatMap((item) => (item.kind === "skill" ? [item.data.text, ...item.data.tools] : item.data.tools));
  const technologies = new Set(named.map((name) => name.trim().toLowerCase()).filter((name) => TECHNOLOGY_NAMES.has(name)));
  return technologies.size >= MIN_TECHNOLOGIES;
}
