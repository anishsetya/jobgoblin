// The steps of the setup wizard, and the hook that moves between them.
// 1 Welcome, 2 Connect Claude, 3 Your folder, 4 Your resume, 5 Your story, 6 Tell us more, 7 Form answers,
// 8 Targets, 9 Finish.
// Spec: PRD "Setup wizard: seven screens with one task each and a progress bar", ARCHITECTURE.md section 12.
import { useNavigate } from "@tanstack/react-router";

// Each step's number, in one place: a step names itself by key, so adding a step can't leave another step
// pointing at its old number.
export const SETUP_STEP = {
  welcome: 1,
  connect: 2,
  folder: 3,
  resume: 4,
  story: 5,
  interview: 6,
  answers: 7,
  targets: 8,
  finish: 9,
} as const;

export const SETUP_STEP_COUNT = SETUP_STEP.finish;

// The step number from the address, kept inside 1..9. Anything else starts at the first step.
export function parseSetupStep(value: string): number {
  const step = Number.parseInt(value, 10);
  const isValid = Number.isInteger(step) && step >= 1 && step <= SETUP_STEP_COUNT;
  return isValid ? step : 1;
}

export function useSetupNavigation(step: number): { goBack: () => void; goNext: () => void } {
  const navigate = useNavigate();

  function goToStep(target: number): void {
    void navigate({ to: "/setup/$step", params: { step: String(target) } });
  }

  return {
    goBack: () => goToStep(Math.max(1, step - 1)),
    goNext: () => goToStep(Math.min(SETUP_STEP_COUNT, step + 1)),
  };
}
