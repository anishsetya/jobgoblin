// Profile > Main resume: the master resume as it prints, which tailoring starts from and Review compares
// against. Code ranks Your story and fills one page; here the person pins lines to keep, hides lines no resume
// may use, and orders the lines of a job. Lines that didn't fit are listed under each entry and can be brought
// back with a pin. Preferences only choose among confirmed items, so nothing here changes a fact. #55.
import type { MasterPreferences, MasterResumeResponse, ResumeEntry, StoryItem } from "@jobgoblin/schemas";
import { MASTER_ORDER_SKILLS } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { useMasterResume, useUpdateMasterPreferences } from "@/api/masterResume";
import { ErrorNotice } from "@/components/ErrorNotice";
import { LoadingNote } from "@/components/LoadingNote";
import { MasterLine } from "@/components/MasterLine";
import { ResumeLayoutCard } from "@/components/ResumeLayoutCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { hide, move, show, togglePin } from "@/lib/masterPreferences";
import { nameWithOrganization } from "@/lib/storyGroups";

function entryTitle(item: StoryItem | undefined): string {
  return item === undefined ? "" : nameWithOrganization(item);
}

export function MainResumeTab() {
  const { t } = useTranslation();
  const master = useMasterResume();
  const update = useUpdateMasterPreferences();

  if (master.isPending) return <LoadingNote />;
  if (master.isError) return <ErrorNotice error={master.error} onRetry={() => void master.refetch()} />;

  const view: MasterResumeResponse = master.data;
  const preferences = view.preferences;
  const itemsById = new Map(view.storyItems.map((item) => [item.id, item]));
  const save = (next: MasterPreferences): void => update.mutate(next);
  const busy = update.isPending;

  const shownIds = new Set([
    ...[...view.body.sections.experience, ...view.body.sections.projects].flatMap((entry) => entry.bullets.map((bullet) => bullet.src)),
    ...view.body.skills.map((skill) => skill.src),
  ]);
  const notShownUnder = (parentId: string): StoryItem[] =>
    view.storyItems.filter((item) => item.kind === "achievement" && item.parentId === parentId && !shownIds.has(item.id) && !preferences.hidden.includes(item.id));

  function renderEntry(entry: ResumeEntry) {
    const bulletIds = entry.bullets.map((bullet) => bullet.src);
    const leftOff = notShownUnder(entry.src);
    return (
      <div key={entry.src} className="space-y-1">
        <h4 className="text-sm font-semibold">{entryTitle(itemsById.get(entry.src))}</h4>
        <ul className="divide-y divide-line">
          {entry.bullets.map((bullet, index) => (
            <MasterLine
              key={bullet.src}
              text={bullet.text}
              isOnPage
              isPinned={preferences.pinned.includes(bullet.src)}
              disabled={busy}
              onTogglePin={() => save(togglePin(preferences, bullet.src))}
              onHide={() => save(hide(preferences, bullet.src))}
              onMove={(direction) => save(move(preferences, entry.src, bulletIds, bullet.src, direction))}
              canMoveUp={index > 0}
              canMoveDown={index < entry.bullets.length - 1}
            />
          ))}
          {leftOff.map((item) => (
            <MasterLine
              key={item.id}
              text={item.data.text}
              isOnPage={false}
              isPinned={false}
              disabled={busy}
              onTogglePin={() => save(togglePin(preferences, item.id))}
              onHide={() => save(hide(preferences, item.id))}
            />
          ))}
        </ul>
      </div>
    );
  }

  const skillIds = view.body.skills.map((skill) => skill.src);
  const skillsLeftOff = view.storyItems.filter((item) => item.kind === "skill" && !shownIds.has(item.id) && !preferences.hidden.includes(item.id));
  const hiddenItems = preferences.hidden.map((id) => itemsById.get(id)).filter((item) => item !== undefined);
  const percent = view.pageFill === null ? null : Math.round(view.pageFill * 100);

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-muted">{t("profile:mainResume.intro")}</p>
      {percent !== null && (
        <p role="status" className="text-sm">
          {view.pages !== null && view.pages > 1 ? t("profile:mainResume.overflow") : t("profile:mainResume.fill", { percent })}
        </p>
      )}
      <ErrorNotice error={update.error} />

      <ResumeLayoutCard />

      <Card title={t("profile:mainResume.experience")}>
        <div className="space-y-5">{view.body.sections.experience.map(renderEntry)}</div>
      </Card>

      {view.body.sections.projects.length > 0 && (
        <Card title={t("profile:mainResume.projects")}>
          <div className="space-y-5">{view.body.sections.projects.map(renderEntry)}</div>
        </Card>
      )}

      <Card title={t("profile:mainResume.skills")}>
        <ul className="divide-y divide-line">
          {view.body.skills.map((skill, index) => (
            <MasterLine
              key={skill.src}
              text={skill.text}
              isOnPage
              isPinned={preferences.pinned.includes(skill.src)}
              disabled={busy}
              onTogglePin={() => save(togglePin(preferences, skill.src))}
              onHide={() => save(hide(preferences, skill.src))}
              onMove={(direction) => save(move(preferences, MASTER_ORDER_SKILLS, skillIds, skill.src, direction))}
              canMoveUp={index > 0}
              canMoveDown={index < view.body.skills.length - 1}
            />
          ))}
          {skillsLeftOff.map((item) => (
            <MasterLine
              key={item.id}
              text={item.data.text}
              isOnPage={false}
              isPinned={false}
              disabled={busy}
              onTogglePin={() => save(togglePin(preferences, item.id))}
              onHide={() => save(hide(preferences, item.id))}
            />
          ))}
        </ul>
      </Card>

      {hiddenItems.length > 0 && (
        <Card title={t("profile:mainResume.hidden")} description={t("profile:mainResume.hiddenHint")}>
          <ul className="divide-y divide-line">
            {hiddenItems.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <p className="min-w-0 flex-1 text-sm text-muted">{item.data.text}</p>
                <Button size="small" variant="ghost" disabled={busy} onClick={() => save(show(preferences, item.id))} aria-label={t("profile:mainResume.showLabel", { text: item.data.text })}>
                  {t("profile:mainResume.show")}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
