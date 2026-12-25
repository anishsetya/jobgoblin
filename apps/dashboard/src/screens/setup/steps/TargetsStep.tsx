// Step 8: targets. What kind of job the person wants, and what to leave out or point out (roles to avoid, jobs
// to skip, risks to flag). Where they can work and how senior a job may be follow from step 7 and are shown
// here read-only. Saved targets change the next Find jobs run. Spec: PRD P4.
import { useTranslation } from "react-i18next";
import { TargetsForm } from "@/components/TargetsForm";
import { SetupFrame } from "../SetupFrame";
import { SETUP_STEP, useSetupNavigation } from "../setupSteps";

export function TargetsStep() {
  const { t } = useTranslation();
  const { goNext } = useSetupNavigation(SETUP_STEP.targets);

  return (
    <SetupFrame step={SETUP_STEP.targets} title={t("setup:targets.title")} description={t("setup:targets.description")} hideContinue>
      <TargetsForm saveLabel={t("setup:saveAndContinue")} onSaved={goNext} />
    </SetupFrame>
  );
}
