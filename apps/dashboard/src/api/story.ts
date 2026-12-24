// Your story: the experiences, projects, achievements and skills the person confirms, and the
// resume upload that fills it in.
// Routes: GET/POST /api/story, PUT /api/story/:id, POST /api/story/:id/confirm and /reject, POST /api/story/confirm,
// POST /api/import-resume. Spec: ARCHITECTURE.md sections 5.2 and 11.
import {
  type AddStoryItemRequest,
  type EditStoryItemRequest,
  ImportResumeResponse,
  StoryItem,
  type UploadKind,
} from "@jobgoblin/schemas";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, arrayOf } from "./client";
import { invalidateProfileData } from "./invalidate";
import { queryKeys } from "./keys";

export function useStory() {
  return useQuery({
    queryKey: queryKeys.story(),
    queryFn: () => apiFetch("/api/story", { schema: arrayOf(StoryItem) }),
  });
}


export function useAddStoryItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (item: AddStoryItemRequest) =>
      apiFetch("/api/story", { method: "POST", json: item, schema: StoryItem }),
    onSuccess: () => invalidateProfileData(queryClient),
  });
}

export function useUpdateStoryItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { itemId: string; changes: EditStoryItemRequest }) =>
      apiFetch(`/api/story/${encodeURIComponent(variables.itemId)}`, {
        method: "PUT",
        json: variables.changes,
        schema: StoryItem,
      }),
    onSuccess: () => invalidateProfileData(queryClient),
  });
}

function useStoryItemDecision(decision: "confirm" | "reject") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      apiFetch(`/api/story/${encodeURIComponent(itemId)}/${decision}`, { method: "POST", json: {}, schema: StoryItem }),
    onSuccess: () => invalidateProfileData(queryClient),
  });
}

// "Confirm": the item may now appear in resumes and fit scores.
export function useConfirmStoryItem() {
  return useStoryItemDecision("confirm");
}

// "Confirm all": several waiting items in one request, so the screen reloads once instead of once per item.
export function useConfirmStoryItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemIds: string[]) =>
      apiFetch("/api/story/confirm", { method: "POST", json: { ids: itemIds }, schema: arrayOf(StoryItem) }),
    onSuccess: () => invalidateProfileData(queryClient),
  });
}

// "Drop": the item is never used.
export function useRejectStoryItem() {
  return useStoryItemDecision("reject");
}


// Uploads a resume (or a LinkedIn PDF) as a file. The answer is { runId }; runId is null after a LinkedIn upload alone. The setup run starts after the resume upload,
// so the LinkedIn file, if there is one, must be uploaded first.
export function useImportResume() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { file: File; kind: UploadKind }) => {
      const form = new FormData();
      form.append("kind", variables.kind);
      form.append("file", variables.file);
      return apiFetch("/api/import-resume", { method: "POST", form, schema: ImportResumeResponse });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.today() }),
  });
}
