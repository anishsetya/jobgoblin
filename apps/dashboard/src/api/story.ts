// Your story: the experiences, projects, achievements and skills the person confirms, and the
// resume upload that fills it in.
// Routes: GET/POST /api/story, GET /api/story/checks, PUT /api/story/:id, POST /api/story/confirm, /reject and
// /restore, POST /api/import-resume. Spec: ARCHITECTURE.md sections 5.2 and 11.
import {
  type AddStoryItemRequest,
  type EditStoryItemRequest,
  ImportResumeResponse,
  type RestoreStoryItemsRequest,
  StoryCheck,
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

// The waiting items that need a look before the person confirms the page, and why (#86).
export function useStoryChecks() {
  return useQuery({
    queryKey: queryKeys.storyChecks(),
    queryFn: () => apiFetch("/api/story/checks", { schema: arrayOf(StoryCheck) }),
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

// "Looks right": the given waiting items may now appear in resumes and fit scores.
export function useConfirmStoryItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemIds: string[]) =>
      apiFetch("/api/story/confirm", { method: "POST", json: { ids: itemIds }, schema: arrayOf(StoryItem) }),
    onSuccess: () => invalidateProfileData(queryClient),
  });
}

// "Leave out": the items are never used. A job or project takes its lines with it.
export function useRejectStoryItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemIds: string[]) =>
      apiFetch("/api/story/reject", { method: "POST", json: { ids: itemIds }, schema: arrayOf(StoryItem) }),
    onSuccess: () => invalidateProfileData(queryClient),
  });
}

// "Undo" gives each left-out item the status it had; "Bring back" makes it wait to be confirmed.
export function useRestoreStoryItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: RestoreStoryItemsRequest["items"]) =>
      apiFetch("/api/story/restore", { method: "POST", json: { items }, schema: arrayOf(StoryItem) }),
    onSuccess: () => invalidateProfileData(queryClient),
  });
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
