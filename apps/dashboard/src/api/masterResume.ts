// The main (master) resume and the person's pins, hides and order that shape it.
// Routes: GET /api/master-resume, PUT /api/master-resume/preferences. Spec: ARCHITECTURE.md section 11. #55.
import { MasterResumeResponse, type MasterPreferences } from "@jobgoblin/schemas";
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
