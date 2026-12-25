// "Suggest lines from these answers": saves the answers, starts a story run for the job or project, shows its progress,
// and says where the suggestions went when it ends. They arrive in Your story as waiting items (#54).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLiveRun } from "@/api/runs";
import { useStartStoryRun } from "@/api/storyInterview";
import { ErrorNotice } from "./ErrorNotice";
import { RunCard } from "./RunCard";
import { Button } from "./ui/Button";

type StorySuggestionsButtonProps = {
  itemId: string;
  label: string;
  hasAnswers: boolean;
  // The run reads the saved answers, so they are saved first. False when that failed.
  saveFirst: () => Promise<boolean>;
};

export function StorySuggestionsButton({ itemId, label, hasAnswers, saveFirst }: StorySuggestionsButtonProps) {
  const { t } = useTranslation();
  const start = useStartStoryRun();
  const [runId, setRunId] = useState<string | null>(null);
  const run = useLiveRun(runId);
  const isActive = run === null ? runId !== null : run.status === "queued" || run.status === "running";

  async function suggest(): Promise<void> {
    if (await saveFirst()) start.mutate([itemId], { onSuccess: (started) => setRunId(started.id) });
  }

  return (
    <div className="space-y-3">
      <Button disabled={!hasAnswers || start.isPending || isActive} onClick={() => void suggest()}>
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
