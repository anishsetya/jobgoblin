// This resume was made before Your story or the rules resumes are made by last changed, so it may leave out what a
// new one would show. "Make it again" sends it back for a new draft (#51). On Review, and on Open application for a
// resume that is approved but not sent: there the person is told first that their approval is cancelled.
import type { ApplicationDetail } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { useRemakeResumes } from "@/api/applications";
import { ErrorNotice } from "./ErrorNotice";
import { Button } from "./ui/Button";

type ResumeOutOfDateNoticeProps = { detail: ApplicationDetail; onMadeAgain?: () => void };

export function ResumeOutOfDateNotice({ detail, onMadeAgain }: ResumeOutOfDateNoticeProps) {
  const { t } = useTranslation();
  const remake = useRemakeResumes();
  const { application, actions } = detail;

  return (
    <div role="status" className="space-y-2 rounded-notice border border-flag-line bg-flag-soft px-4 py-3 text-sm text-flag">
      <p className="font-bold">{t("review:outOfDate.title")}</p>
      <p>{t(application.status === "Approved" ? "review:outOfDate.bodyApproved" : "review:outOfDate.body")}</p>
      <Button
        size="small"
        disabled={remake.isPending || !actions.canRequestEdit}
        onClick={() => remake.mutate([application.id], { onSuccess: onMadeAgain })}
      >
        {t("review:outOfDate.action")}
      </Button>
      <ErrorNotice error={remake.error} />
    </div>
  );
}