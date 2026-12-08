// The story interview: a few short questions about each job and project, so Your story holds more than the
// uploaded resume's own lines (epic #58, root cause 3, #54). The person's answers are kept with the item they
// are about; a story run turns them into pending achievements (and suggested edits of thin ones), which the
// person confirms, edits or drops like everything else. Nothing the person did not say may be added.
// Spec: ARCHITECTURE.md sections 5.2 and 11 (/api/story/interview).
import { z } from "zod";
import { StoryItem } from "./story";

const ANSWER_MAX_CHARACTERS = 4000;
const Answer = z.string().max(ANSWER_MAX_CHARACTERS).default("");

// Every question is optional; an empty answer means "skipped".
export const StoryInterviewAnswers = z.object({
  built: Answer, // What did you do or improve? One thing per line. (Any kind of work, not only things built.)
  tools: Answer, // What did you use to do it? Tools, software, equipment, methods, languages.
  scale: Answer, // How big was it? People, customers, orders, data, budget, team: any numbers.
  part: Answer, // What was your part? Did it alone, owned, led, helped with.
  outcome: Answer, // What changed because of it? A result, a number, who it helped.
});
export type StoryInterviewAnswers = z.infer<typeof StoryInterviewAnswers>;

export const STORY_INTERVIEW_QUESTIONS = ["built", "tools", "scale", "part", "outcome"] as const;

export function hasAnyAnswer(answers: StoryInterviewAnswers): boolean {
  return STORY_INTERVIEW_QUESTIONS.some((question) => answers[question].trim() !== "");
}

// One job or project's interview. updatedAt is null until the person saves an answer.
export const StoryInterview = z.object({
  itemId: z.string(),
  answers: StoryInterviewAnswers,
  updatedAt: z.iso.datetime().nullable(),
});
export type StoryInterview = z.infer<typeof StoryInterview>;

// GET /api/story/interview: one interview for every confirmed experience and project.
export const StoryInterviewsResponse = z.object({
  interviews: z.array(StoryInterview),
});
export type StoryInterviewsResponse = z.infer<typeof StoryInterviewsResponse>;

// POST /api/story/interview/run: turn the answers for these jobs and projects into suggestions.
export const StartStoryRunRequest = z.object({
  itemIds: z.array(z.string().min(1)).min(1).max(50),
});
export type StartStoryRunRequest = z.infer<typeof StartStoryRunRequest>;

// What a story run reads for one job or project (get_story_interview).
export const StoryInterviewRole = z.object({
  item: StoryItem, // the experience or project
  achievements: z.array(StoryItem), // its achievements that are not dropped, so the run can enrich and not repeat them
  answers: StoryInterviewAnswers,
});
export type StoryInterviewRole = z.infer<typeof StoryInterviewRole>;
