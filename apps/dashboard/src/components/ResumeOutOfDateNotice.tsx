// On Review: this resume was made before the last change to Your story (an achievement confirmed, edited or
// dropped since), so it may leave out what is now true. "Make it again" sends it back for a new draft (#51).
import { useTranslation } from "react-i18next";
import { useRemakeResumes } from "@/api/applications";
import { ErrorNotice } from "./ErrorNotice";
import { Button } from "./ui/Button";

export function ResumeOutOfDateNotice({ applicationId }: { applicationId: string }) {
  const { t } = useTranslation();
  const remake = useRemakeResumes();

  return (
    <div role="status" className="space-y-2 rounded-notice border border-flag-line bg-flag-soft px-4 py-3 text-sm text-flag">
      <p className="font-bold">{t("review:outOfDate.title")}</p>
      <p>{t("review:outOfDate.body")}</p>
      <Button size="small" disabled={remake.isPending} onClick={() => remake.mutate([applicationId])}>
        {t("review:outOfDate.action")}
      </Button>
      <ErrorNotice error={remake.error} />
    </div>
  );
}
