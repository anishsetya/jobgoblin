// Your story as one page that reads like the person's resume (#86): the lines that need a look first, then headline,
// summary, jobs, projects, skills and education, each with a way to edit it or leave it out, and at the end a way to add
// what is missing and to bring back what was left out. The screen around it owns the button that confirms the page:
// setup's "Looks right, continue" and Profile's "Looks right". Nothing here confirms anything.
// Spec: docs/superpowers/specs/2026-12-24-one-page-story-check-design.md.
import type { StoryItem } from "@jobgoblin/schemas";
import { useEffect, useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useStoryChecks } from "@/api/story";
import { useActiveStoryRun } from "@/api/storyInterview";
import { groupStory, type StoryGroup } from "@/lib/storyGroups";
import { AddStoryItemDialog } from "./AddStoryItemDialog";
import { EmptyState } from "./EmptyState";
import { ErrorNotice } from "./ErrorNotice";
import { LeftOutList } from "./LeftOutList";
import { LoadingNote } from "./LoadingNote";
import { RunCard } from "./RunCard";
import { SkillTags } from "./SkillTags";
import { StoryChecks } from "./StoryChecks";
import { StoryEntry } from "./StoryEntry";
import { StoryLine } from "./StoryLine";
import { TellUsMoreDialog } from "./TellUsMoreDialog";
import { useStoryPage, type StoryPageControls } from "./useStoryPage";

type StoryPageProps = {
  items: StoryItem[];
  // Told when a form opens or closes, so the button that confirms the page can wait for unsaved words.
  onEditingChange?: (isEditing: boolean) => void;
};

export function StoryPage({ items, onEditingChange }: StoryPageProps) {
  const { t } = useTranslation();
  const checks = useStoryChecks();
  const activeRun = useActiveStoryRun();
  const { controls, keptInPlace, hasOpenForm, announcement, error } = useStoryPage(items);

  useEffect(() => onEditingChange?.(hasOpenForm), [hasOpenForm, onEditingChange]);

  if (checks.isPending) return <LoadingNote />;

  // A suggested better version of a line is shown under "to check" only: on the page it would look like a copy.
  const story = groupStory(items.filter((item) => item.editOf == null), keptInPlace);
  const isEmpty = items.every((item) => item.status === "rejected" && !keptInPlace.has(item.id));

  return (
    <div className="space-y-6">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <ErrorNotice error={checks.error} onRetry={() => void checks.refetch()} />
      <ErrorNotice error={error} />
      {activeRun !== null && <RunCard run={activeRun} headingLevel={2} />}
      <StoryChecks checks={checks.data ?? []} items={items} page={controls} />

      {isEmpty ? (
        <EmptyState
          title={t("story:empty.title")}
          description={t("story:empty.description")}
          action={<AddStoryItemDialog items={items} openLabel={t("story:addJob")} initialKind="experience" />}
        />
      ) : (
        <div className="divide-y divide-line rounded-card bg-surface px-6 py-1 shadow-card">
          <Lines title={t("common:story.sections.headline")} items={story.headlines} page={controls} />
          <Lines title={t("common:story.sections.summary")} items={story.summaries} page={controls} />
          <Entries title={t("common:story.sections.experience")} groups={story.experiences} page={controls} canTellMore />
          <Entries title={t("common:story.sections.projects")} groups={story.projects} page={controls} canTellMore />
          {story.skills.length > 0 && (
            <Section title={t("common:story.sections.skills")}>
              <SkillTags skills={story.skills} page={controls} />
            </Section>
          )}
          <Entries title={t("common:story.sections.education")} groups={story.education.map((parent) => ({ parent, children: [] }))} page={controls} />
          <Lines title={t("common:story.sections.other")} items={story.orphans} page={controls} />
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        {!isEmpty && <AddStoryItemDialog items={items} openLabel={t("story:addMissing")} />}
        <LeftOutList items={items} page={controls} />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-2 py-4">
      <h2 id={headingId} className="heading-panel">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Lines({ title, items, page }: { title: string; items: StoryItem[]; page: StoryPageControls }) {
  if (items.length === 0) return null;
  return (
    <Section title={title}>
      {items.map((item) => (
        <StoryLine key={item.id} item={item} page={page} />
      ))}
    </Section>
  );
}

type EntriesProps = { title: string; groups: StoryGroup[]; page: StoryPageControls; canTellMore?: boolean };

function Entries({ title, groups, page, canTellMore = false }: EntriesProps) {
  if (groups.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="space-y-4">
        {groups.map((group) => (
          <li key={group.parent.id}>
            <StoryEntry group={group} page={page} footer={canTellMore ? <TellUsMoreDialog item={group.parent} /> : null} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
