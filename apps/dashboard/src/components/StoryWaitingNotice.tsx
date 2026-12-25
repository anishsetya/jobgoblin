// A warning that Your story still has items waiting for the person, shown where resumes are judged
// (Today and Review). Only confirmed items reach a resume: a person who finished setup with every
// achievement waiting got resumes of job titles and skills only, and nothing said why. Spec: PRD P2.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useStory } from "@/api/story";
import { Button } from "./ui/Button";

export function StoryWaitingNotice() {
  const { t } = useTranslation();
  const story = useStory();

  const items = story.data ?? [];
  const waitingCount = items.filter((item) => item.status === "pending").length;
  if (waitingCount === 0) return null;

  const hasConfirmedAchievement = items.some((item) => item.kind === "achievement" && item.status === "confirmed");

  return (
    <div role="status" className="space-y-2 rounded-notice border border-flag-line bg-flag-soft px-4 py-3 text-sm text-flag">
      <p className="font-bold">{t("common:storyWaiting.title", { count: waitingCount })}</p>
      <p>
        {hasConfirmedAchievement ? t("common:storyWaiting.someConfirmed") : t("common:storyWaiting.noAchievements")}
      </p>
      <Button asChild size="small">
        <Link to="/profile/$tab" params={{ tab: "story" }}>
          {t("common:storyWaiting.action")}
        </Link>
      </Button>
    </div>
  );
}
