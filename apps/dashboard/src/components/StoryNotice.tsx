// Today's word on Your story, said once instead of once per job (#51): no confirmed achievement means no
// resume is made at all; items still waiting never reach a resume; and resumes made before Your story or
// the resume rules last changed can be made again in one go. The counts come from the server (TodayResponse.story).
import type { StorySummary } from "@jobgoblin/schemas";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useRemakeResumes } from "@/api/applications";
import { ErrorNotice } from "./ErrorNotice";
import { Button } from "./ui/Button";

const NOTICE_CLASSES = "space-y-2 rounded-notice border border-flag-line bg-flag-soft px-4 py-3 text-sm text-flag";

function OpenStoryLink() {
  const { t } = useTranslation();
  return (
    <Button asChild size="small">
      <Link to="/profile/$tab" params={{ tab: "story" }}>
        {t("common:storyWaiting.action")}
      </Link>
    </Button>
  );
}

export function StoryNotice({ summary }: { summary: StorySummary }) {
  const { t } = useTranslation();
  const remake = useRemakeResumes();

  const hasNoAchievements = summary.confirmedAchievements === 0;
  const hasWaiting = summary.waiting > 0;
  const hasOutOfDate = summary.outOfDateResumes > 0 && !hasNoAchievements;

  return (
    <>
      {(hasNoAchievements || hasWaiting) && (
        <div role="status" className={NOTICE_CLASSES}>
          <p className="font-bold">
            {hasNoAchievements ? t("common:storyNotice.onHoldTitle") : t("common:storyWaiting.title", { count: summary.waiting })}
          </p>
          <p>{hasNoAchievements ? t("common:storyNotice.onHold") : t("common:storyWaiting.someConfirmed")}</p>
          <OpenStoryLink />
        </div>
      )}
      {hasOutOfDate && (
        <div role="status" className={NOTICE_CLASSES}>
          <p className="font-bold">{t("common:storyNotice.outOfDateTitle", { count: summary.outOfDateResumes })}</p>
          <p>{t("common:storyNotice.outOfDate")}</p>
          <Button size="small" disabled={remake.isPending} onClick={() => remake.mutate(undefined)}>
            {t("common:storyNotice.remakeAll", { count: summary.outOfDateResumes })}
          </Button>
          <ErrorNotice error={remake.error} />
        </div>
      )}
    </>
  );
}
