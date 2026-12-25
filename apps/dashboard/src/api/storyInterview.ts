// The story interview (#54): the person's answers about each job and project, and the story run that turns them
// into suggestions. Routes: GET /api/story/interview, PUT /api/story/:id/interview, POST /api/story/interview/run.
import { Run, StoryInterview, StoryInterviewsResponse, type StoryInterviewAnswers } from "@jobgoblin/schemas";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import { invalidateProfileData } from "./invalidate";
import { queryKeys } from "./keys";
import { rememberRun } from "./runs";
import { useToday } from "./today";

export function useStoryInterviews() {
  return useQuery({
    queryKey: queryKeys.storyInterviews(),
    queryFn: () => apiFetch("/api/story/interview", { schema: StoryInterviewsResponse }),
  });
}

export function useSaveInterviewAnswers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { itemId: string; answers: StoryInterviewAnswers }) =>
      apiFetch(`/api/story/${encodeURIComponent(variables.itemId)}/interview`, {
        method: "PUT",
        json: variables.answers,
        schema: StoryInterview,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.storyInterviews() }),
  });
}

// The story run that is writing lines right now, or null. The page waits for it before it can be confirmed, so a line
// never arrives after the person said that everything looks right.
export function useActiveStoryRun(): Run | null {
  const today = useToday();
  return today.data?.running.find((run) => run.kind === "story" && (run.status === "queued" || run.status === "running")) ?? null;
}

// "Suggest lines from my answers": the run's suggestions arrive in Your story as pending items.
export function useStartStoryRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemIds: string[]) => apiFetch("/api/story/interview/run", { method: "POST", json: { itemIds }, schema: Run }),
    onSuccess: async (run) => {
      rememberRun(queryClient, run);
      await invalidateProfileData(queryClient);
    },
  });
}
