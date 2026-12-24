// Step 6: Tell us more. A few short, optional questions about each job and project, so Your story holds more
// than the uploaded resume's own lines and each tailored resume has real choices (#54). "Suggest lines" turns the
// answers into pending lines, which the person confirms here like any other. Every question can be skipped, and
// so can the step: Continue only waits for suggestions that are still waiting for a decision. Spec: PRD P2.
import type { StoryInterview } from "@jobgoblin/schemas";
import { hasAnyAnswer } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { useStory } from "@/api/story";
import { useStoryInterviews } from "@/api/storyInterview";
import { ConfirmAllButton } from "@/components/ConfirmAllButton";
import { ErrorNotice } from "@/components/ErrorNotice";
import { LoadingNote } from "@/components/LoadingNote";
import { StoryInterviewForm } from "@/components/StoryInterviewForm";
import { StoryList } from "@/components/StoryList";
import { StorySuggestionsButton } from "@/components/StorySuggestionsButton";
import { SetupFrame } from "../SetupFrame";
import { SETUP_STEP } from "../setupSteps";

export function InterviewStep() {
  const { t } = useTranslation();
  const story = useStory();
  const interviews = useStoryInterviews();

  const items = story.data ?? [];
  const waitingCount = items.filter((item) => item.status === "pending").length;
  const roles = items.filter((item) => (item.kind === "experience" || item.kind === "project") && item.status === "confirmed");
  const interviewById = new Map((interviews.data?.interviews ?? []).map((interview) => [interview.itemId, interview]));
  const answeredIds = roles.filter((role) => {
    const interview = interviewById.get(role.id);
    return interview !== undefined && hasAnyAnswer(interview.answers);
  }).map((role) => role.id);

  function renderForms() {
    if (story.isPending || interviews.isPending) return <LoadingNote />;
    if (story.isError) return <ErrorNotice error={story.error} onRetry={() => void story.refetch()} />;
    if (interviews.isError) return <ErrorNotice error={interviews.error} onRetry={() => void interviews.refetch()} />;
    return (
      <div className="space-y-8">
        {roles.map((role) => {
          const interview: StoryInterview = interviewById.get(role.id) ?? { itemId: role.id, answers: { built: "", tools: "", scale: "", part: "", outcome: "" }, updatedAt: null };
          return (
            <div key={role.id} className="rounded-lg border border-line bg-surface p-4">
              <StoryInterviewForm item={role} interview={interview} />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <SetupFrame step={SETUP_STEP.interview} title={t("setup:interview.title")} description={t("setup:interview.description")} canContinue={waitingCount === 0}>
      <div className="space-y-6">
        {renderForms()}
        <StorySuggestionsButton itemIds={answeredIds} label={t("setup:interview.suggest")} />
        {waitingCount > 0 && (
          <section className="space-y-3" aria-labelledby="interview-suggestions-heading">
            <h2 id="interview-suggestions-heading" className="text-base font-semibold">
              {t("setup:interview.suggestions", { count: waitingCount })}
            </h2>
            <p className="text-sm">{t("setup:interview.decide")}</p>
            <ConfirmAllButton items={items} />
            <StoryList items={items} mode="pending" />
          </section>
        )}
      </div>
    </SetupFrame>
  );
}
