// submit_resume_draft takes the draft flat (#27): headline, summary, experience, projects, skill ids and education ids at the
// top. This turns it into the ResumeBody every check, the renderer and storage use. A skill's text is its story
// item's text, so the run never retypes it; an id that is not a story item keeps the id as its text, so the truth
// trace names it as untraced instead of the schema failing on an empty line.
// Spec: ARCHITECTURE.md section 9 (submit_resume_draft).
import type { ResumeBody, StoryItem, SubmitResumeDraftInput } from "@jobgoblin/schemas";

export function resumeBodyFromDraftInput(input: SubmitResumeDraftInput, storyItems: readonly StoryItem[]): ResumeBody {
  const textById = new Map(storyItems.map((item) => [item.id, item.data.text]));
  return {
    headline: input.headline,
    // Left out when the run sent none, so a resume without a summary keeps the id it always had.
    ...(input.summary === undefined || input.summary === null ? {} : { summary: input.summary }),
    sections: { experience: input.experience, projects: input.projects },
    skills: input.skillIds.map((id) => ({ src: id, text: textById.get(id) ?? id })),
    education: input.educationIds.map((id) => ({ src: id })),
  };
}

// The other way, for tests and the fake claude's helpers: a ResumeBody as the flat input a run sends.
export function draftInputFromResumeBody(applicationId: string, body: ResumeBody): SubmitResumeDraftInput {
  return {
    applicationId,
    headline: body.headline,
    summary: body.summary ?? null,
    experience: body.sections.experience,
    projects: body.sections.projects,
    skillIds: body.skills.map((skill) => skill.src),
    educationIds: body.education.map((school) => school.src),
  };
}

// A check names a place in the ResumeBody ("sections.experience[0].bullets[2]", "skills[3]"); the run wrote the flat
// input, so the place is given in its words ("experience[0].bullets[2]", "skillIds[3]").
export function draftInputPath(bodyPath: string | undefined): string | undefined {
  if (bodyPath === undefined) return undefined;
  return bodyPath
    .replace(/^sections\./, "")
    .replace(/^skills\[(\d+)\]/, "skillIds[$1]")
    .replace(/^education\[(\d+)\]/, "educationIds[$1]");
}
