// Details a kept line lost (#57). The truth trace refuses a changed or added fact but allows dropping one, so a
// rewrite could shorten the strongest bullet and lose "hundreds of" or "2M", which is often exactly what a reader
// looks for. This finds, for every bullet on the resume, the numbers and scale phrases its story item has that the
// bullet no longer shows. It never stops a draft: the run is told, and Review shows it.
// Spec: ARCHITECTURE.md section 8.4.
import type { ResumeBody, StoryItem } from "@jobgoblin/schemas";
import { extractFacts, vocabularyFromStory } from "./facts";

export type LostDetail = { path: string; itemId: string; lost: string[] };

// "hundreds of shipments", "thousands of users", "every service", "across 12 teams" without the number part.
const SCALE_PHRASES = /\b(hundreds|thousands|millions|billions|dozens|tens) of\b|\bevery (service|team|customer|deploy|release)\b/gi;

export function findLostDetails(body: ResumeBody, storyItems: readonly StoryItem[]): LostDetail[] {
  const byId = new Map(storyItems.map((item) => [item.id, item]));
  const vocabulary = vocabularyFromStory(storyItems);
  const lost: LostDetail[] = [];

  const sections = [
    ["sections.experience", body.sections.experience],
    ["sections.projects", body.sections.projects],
  ] as const;
  for (const [sectionPath, entries] of sections) {
    entries.forEach((entry, entryIndex) => {
      entry.bullets.forEach((bullet, bulletIndex) => {
        const item = byId.get(bullet.src);
        if (item === undefined) return;
        const missing = detailsOf(item, vocabulary).filter((detail) => !showsDetail(bullet.text, detail, vocabulary));
        if (missing.length === 0) return;
        lost.push({ path: `${sectionPath}[${entryIndex}].bullets[${bulletIndex}]`, itemId: item.id, lost: missing.map((detail) => detail.shown) });
      });
    });
  }
  return lost;
}

type Detail = { shown: string; numberKey: string | null };

// The item's numbers (from its numbers list and its text) and its scale phrases.
function detailsOf(item: StoryItem, vocabulary: ReturnType<typeof vocabularyFromStory>): Detail[] {
  const details = new Map<string, Detail>();
  for (const fact of extractFacts([item.data.text, ...item.data.numbers].join("\n"), vocabulary)) {
    if (fact.kind === "number") details.set(fact.key, { shown: fact.shown, numberKey: fact.key });
  }
  for (const match of item.data.text.matchAll(SCALE_PHRASES)) {
    details.set(`scale:${match[0].toLowerCase()}`, { shown: match[0], numberKey: null });
  }
  return [...details.values()];
}

function showsDetail(text: string, detail: Detail, vocabulary: ReturnType<typeof vocabularyFromStory>): boolean {
  if (detail.numberKey !== null) return extractFacts(text, vocabulary).some((fact) => fact.key === detail.numberKey);
  return text.toLowerCase().includes(detail.shown.toLowerCase());
}

// The note a lost detail becomes, for the run and for Review.
export function describeLostDetail(detail: LostDetail): string {
  const what = detail.lost.map((shown) => `"${shown}"`).join(" and ");
  return `A line kept from your story dropped ${what}. Put it back unless leaving it out was on purpose.`;
}
