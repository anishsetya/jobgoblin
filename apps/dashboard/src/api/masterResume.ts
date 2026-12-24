// The main (master) resume and the person's pins, hides and order that shape it.
// Routes: GET /api/master-resume, PUT /api/master-resume/preferences. Spec: ARCHITECTURE.md section 11. #55.
// The layout resumes print in: GET and PUT /api/resume-layout, POST /api/resume-layout/upload (section 8.1).
import { MasterResumeResponse, ResumeLayoutResponse, type MasterPreferences, type ResumeLayout } from "@jobgoblin/schemas";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import { invalidateProfileData } from "./invalidate";
import { queryKeys } from "./keys";

export function useMasterResume() {
  return useQuery({
    queryKey: queryKeys.masterResume(),
    queryFn: () => apiFetch("/api/master-resume", { schema: MasterResumeResponse }),
  });
}

export function useResumeLayout() {
  return useQuery({
    queryKey: queryKeys.resumeLayout(),
    queryFn: () => apiFetch("/api/resume-layout", { schema: ResumeLayoutResponse }),
  });
}

// The master is refitted in the new layout, so it reloads too.
function useLayoutMutation<Variables>(send: (variables: Variables) => Promise<ResumeLayoutResponse>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: async (response) => {
      queryClient.setQueryData(queryKeys.resumeLayout(), response);
      await queryClient.invalidateQueries({ queryKey: queryKeys.masterResume() });
      await invalidateProfileData(queryClient);
    },
  });
}

export function useChooseResumeLayout() {
  return useLayoutMutation((layout: ResumeLayout) => apiFetch("/api/resume-layout", { method: "PUT", json: { layout }, schema: ResumeLayoutResponse }));
}

// Reads only the look of a PDF: its text is not imported and no run starts.
export function useUploadResumeLook() {
  return useLayoutMutation((file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiFetch("/api/resume-layout/upload", { method: "POST", form, schema: ResumeLayoutResponse });
  });
}

// The server answers with the rebuilt master, which is shown at once; the rest of the profile reloads after.
export function useUpdateMasterPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (preferences: MasterPreferences) =>
      apiFetch("/api/master-resume/preferences", { method: "PUT", json: preferences, schema: MasterResumeResponse }),
    onSuccess: async (response) => {
      queryClient.setQueryData(queryKeys.masterResume(), response);
      await invalidateProfileData(queryClient);
    },
  });
}
