// "Suggest lines from my answers": starts a story run for the jobs and projects given, shows its progress, and
// says where the suggestions went when it ends. The suggestions arrive in Your story as pending items (#54).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLiveRun } from "@/api/runs";
import { useStartStoryRun } from "@/api/storyInterview";
import { ErrorNotice } from "./ErrorNotice";
import { RunCard } from "./RunCard";
import { Button } from "./ui/Button";

type StorySuggestionsButtonProps = {
  itemIds: string[];
  label: string;
};

export function StorySuggestionsButton({ itemIds, label }: StorySuggestionsButtonProps) {
  const { t } = useTranslation();
  const start = useStartStoryRun();
  const [runId, setRunId] = useState<string | null>(null);
  const run = useLiveRun(runId);
  const isActive = run === null ? runId !== null : run.status === "queued" || run.status === "running";

  return (
    <div className="space-y-3">
      <Button
        disabled={itemIds.length === 0 || start.isPending || isActive}
        onClick={() => start.mutate(itemIds, { onSuccess: (started) => setRunId(started.id) })}
      >
        {label}
      </Button>
      <ErrorNotice error={start.error} />
      {run !== null && <RunCard run={run} />}
      {run?.status === "done" && (
        <p role="status" className="text-sm">
          {t("common:interview.suggestionsReady")}
        </p>
      )}
    </div>
  );
}
