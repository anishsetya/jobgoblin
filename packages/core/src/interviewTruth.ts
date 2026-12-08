// The truth check on a story run's suggestions (#54). A suggested line may say only what the person said: every
// number, date and named tool in it, and every tool and number it lists, must appear in the person's answers about
// that job or in what Your story and the uploaded resume already say. A strong verb ("led", "owned") is checked
// against narrower sources the caller gives: the answers for a new line, the answers and the line itself for an
// edit. So if the person wrote "contributed to", no new line may say "led", even if another line of that job does.
// Truthfulness control: the interview can add material, never invent it. Spec: ARCHITECTURE.md section 9.
import { extractFacts, mentionsTerm, supportedKeys, type Vocabulary } from "./facts";
import { findStrongVerbs } from "./strongVerbs";

export type SuggestedLine = { text: string; tools: readonly string[]; numbers: readonly string[] };

// Plain-words problems with one suggestion, or none when everything in it traces to the sources.
export function findUnsupportedInSuggestion(
  line: SuggestedLine,
  sources: { facts: readonly string[]; verbs: readonly string[] },
  vocabulary: Vocabulary,
): string[] {
  const sourceTexts = sources.facts;
  const source = sourceTexts.join("\n");
  const supported = supportedKeys(sourceTexts.flatMap((text) => extractFacts(text, vocabulary)));
  const problems: string[] = [];

  for (const fact of extractFacts(line.text, vocabulary)) {
    if (!supported.has(fact.key)) problems.push(`"${fact.shown}" is not in what the person told you or in Your story.`);
  }
  for (const tool of line.tools) {
    if (!mentionsTerm(source, tool)) problems.push(`The tool "${tool}" is not in what the person told you or in Your story.`);
  }
  for (const number of line.numbers) {
    const keys = extractFacts(number, vocabulary).map((fact) => fact.key);
    const isSupported = keys.length > 0 ? keys.every((key) => supported.has(key)) : source.includes(number);
    if (!isSupported) problems.push(`The number "${number}" is not in what the person told you or in Your story.`);
  }

  const sourceVerbs = new Set(findStrongVerbs(sources.verbs.join("\n")).map((used) => used.verb));
  for (const used of findStrongVerbs(line.text)) {
    if (!sourceVerbs.has(used.verb)) {
      problems.push(`"${used.written}" is a stronger verb than the person used. Use their own words for their part.`);
    }
  }
  return [...new Set(problems)];
}
