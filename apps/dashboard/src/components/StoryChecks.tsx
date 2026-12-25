// The waiting lines that need a look, at the top of the Your story page, each with its reason: not word for word what
// the resume says, a note a run or the server left, or a job with no dates. Not shown when there is nothing to check.
// Truthfulness control: what Claude reworded or wrote is pointed out before the person confirms it.
import type { StoryCheck, StoryItem } from "@jobgoblin/schemas";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { nameWithOrganization } from "@/lib/storyGroups";
import { StoryItemForm } from "./StoryItemForm";
import { Button } from "./ui/Button";
import type { StoryPageControls } from "./useStoryPage";

type StoryChecksProps = { checks: StoryCheck[]; items: StoryItem[]; page: StoryPageControls };

export function StoryChecks({ checks, items, page }: StoryChecksProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const itemsById = new Map(items.map((item) => [item.id, item]));

  const shown = checks.flatMap((check) => {
    const item = itemsById.get(check.itemId);
    return item === undefined || item.status !== "pending" || page.isLeftOutHere(item.id) ? [] : [{ check, item }];
  });
  if (shown.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="rounded-notice border border-flag-line bg-flag-soft px-5 py-4">
      <h2 id={headingId} className="heading-panel text-flag">
        {t("story:checks.title", { count: shown.length })}
      </h2>
      <ul className="divide-y divide-flag-line">
        {shown.map(({ check, item }) => (
          <li key={item.id} className="space-y-1 py-3 last:pb-0">
            <StoryCheckLine check={check} item={item} original={item.editOf == null ? undefined : itemsById.get(item.editOf)} page={page} />
          </li>
        ))}
      </ul>
    </section>
  );
}

type StoryCheckLineProps = { check: StoryCheck; item: StoryItem; original: StoryItem | undefined; page: StoryPageControls };

function StoryCheckLine({ check, item, original, page }: StoryCheckLineProps) {
  const { t } = useTranslation();
  const name = nameWithOrganization(item);
  // The same item can also be open in its place further down, so the form here has a key of its own.
  const formKey = `check:${item.id}`;

  if (page.isFormOpen(formKey)) {
    return <StoryItemForm item={item} onDone={() => page.closeForm(formKey)} onLeaveOut={() => page.leaveOut(item)} />;
  }
  return (
    <>
      <p className="font-bold wrap-anywhere">{name}</p>
      <p className="text-sm">{check.reason === "noted" ? item.note : t(`story:checks.${check.reason}`)}</p>
      {check.closestLine !== null && <p className="text-sm wrap-anywhere">{t("story:checks.closest", { line: check.closestLine })}</p>}
      {original !== undefined && <p className="text-sm wrap-anywhere">{t("common:story.replaces", { text: original.data.text })}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="small" variant="tertiary" aria-label={t("story:editLabel", { name })} autoFocus={page.focusKey === formKey} onClick={() => page.openForm(formKey)}>
          {t("common:actions.edit")}
        </Button>
        <Button size="small" variant="tertiary" aria-label={t("story:leaveOutLabel", { name })} onClick={() => page.leaveOut(item)}>
          {t("story:leaveOut")}
        </Button>
      </div>
    </>
  );
}
