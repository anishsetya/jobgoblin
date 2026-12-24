// What changed in this resume compared with the person's main (master) resume: what was added or left
// out, whether the order changed, and every reworded line side by side. The diff holds story item ids,
// so each one is looked up in the story items the server sent along and named the way the resume shows
// it: a bullet by its text, a job or project by its title and organization, skills as one short list.
// Spec: PRD A1 ("changes versus the master resume"), ARCHITECTURE.md section 5.6 (ResumeDiff).
import type { ResumeDiff, StoryItem } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { Card } from "./ui/Card";

type ResumeDiffSummaryProps = {
  diff: ResumeDiff | null;
  storyItems: StoryItem[];
};

// Skills are single words, so they read best as one list; every other part gets its own line.
type SplitIds = { skills: StoryItem[]; lines: StoryItem[]; unknownCount: number };

function splitByKind(ids: readonly string[], itemsById: Map<string, StoryItem>): SplitIds {
  const split: SplitIds = { skills: [], lines: [], unknownCount: 0 };
  for (const id of ids) {
    const item = itemsById.get(id);
    if (item === undefined) split.unknownCount += 1;
    else if (item.kind === "skill") split.skills.push(item);
    else split.lines.push(item);
  }
  return split;
}

// A job, project or school has a title and an organization; a bullet or headline is its text.
function describeItem(item: StoryItem): string {
  const { title, organization, text } = item.data;
  if (item.kind === "achievement" || item.kind === "headline" || item.kind === "summary") return text;
  const name = [title, organization].filter((part) => part !== undefined && part !== "").join(", ");
  return name === "" ? text : name;
}

function ChangeGroup({ ids, itemsById, kind }: { ids: string[]; itemsById: Map<string, StoryItem>; kind: "added" | "removed" }) {
  const { t } = useTranslation();
  if (ids.length === 0) return null;
  const { skills, lines, unknownCount } = splitByKind(ids, itemsById);

  return (
    <div className="space-y-2">
      {lines.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-medium">{t(`common:diff.${kind}`)}</h3>
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">
            {lines.map((item) => (
              <li key={item.id} className="wrap-anywhere">
                {describeItem(item)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {skills.length > 0 && (
        <p className="text-sm">
          <span className="font-medium">{t(`common:diff.skills.${kind}`)}</span>{" "}
          <span className="text-muted">{skills.map((item) => item.data.text).join(", ")}</span>
        </p>
      )}
      {unknownCount > 0 && <p className="text-sm text-muted">{t(`common:diff.unknown.${kind}`, { count: unknownCount })}</p>}
    </div>
  );
}

export function ResumeDiffSummary({ diff, storyItems }: ResumeDiffSummaryProps) {
  const { t } = useTranslation();
  const itemsById = new Map(storyItems.map((item) => [item.id, item]));

  if (diff === null) {
    return (
      <Card title={t("common:diff.title")}>
        <p className="text-sm text-muted">{t("common:diff.none")}</p>
      </Card>
    );
  }

  const hasNoChanges =
    diff.added.length === 0 && diff.removed.length === 0 && diff.reworded.length === 0 && !diff.reordered;

  return (
    <Card title={t("common:diff.title")} description={t("common:diff.description")}>
      <div className="space-y-4">
        {hasNoChanges && <p className="text-sm text-muted">{t("common:diff.same")}</p>}
        <ChangeGroup ids={diff.added} itemsById={itemsById} kind="added" />
        <ChangeGroup ids={diff.removed} itemsById={itemsById} kind="removed" />
        {diff.reordered && <p className="text-sm text-muted">{t("common:diff.reordered")}</p>}
        {diff.reworded.length > 0 && (
          <div>
            <h3 className="mb-1 text-sm font-medium">{t("common:diff.reworded")}</h3>
            <ul className="space-y-3">
              {diff.reworded.map((line) => (
                <li key={line.src} className="text-sm">
                  <p className="text-muted">
                    <span className="font-medium">{t("common:diff.before")}</span> {line.from}
                  </p>
                  <p>
                    <span className="font-medium">{t("common:diff.after")}</span> {line.to}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
