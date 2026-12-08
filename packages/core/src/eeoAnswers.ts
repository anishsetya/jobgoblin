// The equal-opportunity answers, in the words US application forms offer as choices (EEO_CHOICES). A form's dropdown
// has "I am not a protected veteran", not "Not", so an answer typed in the person's own words ("Not",
// "Indian or Asian", "M") is matched to the standard choice it means. An answer that matches no choice is
// kept as written, never guessed at.
// Plain code, not a run: EEO answers are personal and a run never sees them.
// Spec: ARCHITECTURE.md section 5.3 (eeo).
import { EEO_CHOICES, EEO_DEFAULT_ANSWER } from "@jobgoblin/schemas";
import type { EeoSection } from "@jobgoblin/schemas";

export type EeoQuestion = keyof EeoSection;

const [NOT_VETERAN, PROTECTED_VETERAN] = EEO_CHOICES.veteranStatus;
const [NO_DISABILITY, HAS_DISABILITY] = EEO_CHOICES.disability;

const DECLINED = /\b(decline|prefer not|rather not|don'?t wish|do not wish|don'?t want|do not want)\b/i;
const SAYS_NO = /^(no|not|none|nope|n\/a|na|nil)\b|\bnot a\b|\bnon[- ]?veteran\b|\bdo not have\b|\bdon'?t have\b/i;
const SAYS_YES = /^(yes|y)\b/i;

// The standard choice an answer means, or the answer as written when it means none of them.
export function standardEeoAnswer(question: EeoQuestion, answer: string): string {
  const text = answer.trim();
  if (text === "") return text;
  const choices: readonly string[] = EEO_CHOICES[question];
  const exact = choices.find((choice) => choice.toLowerCase() === text.toLowerCase());
  if (exact !== undefined) return exact;
  if (DECLINED.test(text)) return EEO_DEFAULT_ANSWER;
  return MATCHERS[question](text) ?? text;
}

// Every EEO answer of a profile, matched to its standard choice.
export function standardEeoAnswers(eeo: EeoSection): EeoSection {
  return {
    gender: standardEeoAnswer("gender", eeo.gender),
    raceEthnicity: standardEeoAnswer("raceEthnicity", eeo.raceEthnicity),
    veteranStatus: standardEeoAnswer("veteranStatus", eeo.veteranStatus),
    disability: standardEeoAnswer("disability", eeo.disability),
  };
}

const MATCHERS: Record<EeoQuestion, (text: string) => string | null> = {
  gender: matchGender,
  raceEthnicity: matchRaceEthnicity,
  veteranStatus: (text) => yesOrNoChoice(text, PROTECTED_VETERAN, NOT_VETERAN),
  disability: (text) => yesOrNoChoice(text, HAS_DISABILITY, NO_DISABILITY),
};

function matchGender(text: string): string | null {
  if (/^(m|male|man)$/i.test(text)) return "Male";
  if (/^(f|female|woman)$/i.test(text)) return "Female";
  if (/non[- ]?binary/i.test(text)) return "Non-binary";
  return null;
}

// "American Indian" is checked before "Indian": on a US form, Indian (from India) is Asian.
function matchRaceEthnicity(text: string): string | null {
  const lower = text.toLowerCase();
  if (/two or more|multiracial|mixed/.test(lower)) return "Two or more races";
  if (/american indian|alaska/.test(lower)) return "American Indian or Alaska Native";
  if (/hawaiian|pacific islander/.test(lower)) return "Native Hawaiian or Other Pacific Islander";
  if (/\b(asian|indian|south asian|chinese|japanese|korean|filipino|vietnamese|pakistani|bangladeshi)\b/.test(lower)) {
    return "Asian";
  }
  if (/\b(black|african)\b/.test(lower)) return "Black or African American";
  if (/\b(hispanic|latino|latina|latinx)\b/.test(lower)) return "Hispanic or Latino";
  if (/\b(white|caucasian)\b/.test(lower)) return "White";
  return null;
}

function yesOrNoChoice(text: string, yes: string, no: string): string | null {
  if (SAYS_NO.test(text)) return no;
  if (SAYS_YES.test(text)) return yes;
  return null;
}
