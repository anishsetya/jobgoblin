// The settings one run launches with: its kind's fixed settings (RUN_KIND_SETTINGS), plus what the run's own
// input turns on. Today that is one thing: a tailor run with reviewDrafts may start the resume-reviewer subagent,
// so it gets the Agent tool and the subagent's file (#57). Everything is read from the run, so a retry or a
// restart launches exactly as the first try did.
// Spec: ARCHITECTURE.md section 10 (launch steps 3 and 4).
import { RUN_KIND_SETTINGS } from "@jobgoblin/schemas";
import type { Run, RunKindSettings } from "@jobgoblin/schemas";

export function settingsForRun(run: Pick<Run, "kind" | "input">): RunKindSettings {
  const base = RUN_KIND_SETTINGS[run.kind];
  if (!usesReviewer(run)) return base;
  return { ...base, builtInTools: [...base.builtInTools, "Agent"] };
}

// The subagent files written into the run's folder. Only those listed can be started.
export function subagentsForRun(run: Pick<Run, "kind" | "input">): string[] {
  if (run.kind === "hunt") return ["screener"];
  if (usesReviewer(run)) return ["resume-reviewer"];
  return [];
}

function usesReviewer(run: Pick<Run, "kind" | "input">): boolean {
  return run.kind === "tailor" && run.input.reviewDrafts === true;
}
