// Step 7: form answers. These are the things application forms ask: contact details, where you can work, work
// authorization for those places, notice period, pay, equal-opportunity answers. Values found in the resume are
// already filled in for the person to check; saving them is what confirms them. Missing values are marked.
// Spec: PRD P3.
import { useTranslation } from "react-i18next";
import { FormAnswersForm } from "@/components/FormAnswersForm";
import { SetupFrame } from "../SetupFrame";
import { SETUP_STEP, useSetupNavigation } from "../setupSteps";

export function AnswersStep() {
  const { t } = useTranslation();
  const { goNext } = useSetupNavigation(SETUP_STEP.answers);

  return (
    <SetupFrame step={SETUP_STEP.answers} title={t("setup:answers.title")} description={t("setup:answers.description")} hideContinue>
      <FormAnswersForm saveLabel={t("setup:saveAndContinue")} onSaved={goNext} />
    </SetupFrame>
  );
}
