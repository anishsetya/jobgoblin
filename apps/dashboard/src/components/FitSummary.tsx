// How well a job fits: the score and band, the one-line reason, the risks (flags, in amber), the gaps,
// and the parts of Your story that support the fit. A matched line the resume left out says so, so the list never
// claims a line the page no longer shows (#32). Spec: PRD F1, F2 and "Review".
import type { Fit, ResumeBody, StoryItem } from "@jobgoblin/schemas";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BandBadge } from "./BandBadge";
import { Badge } from "./ui/Badge";
import { Card } from "./ui/Card";

type FitSummaryProps = {
  fit: Fit | null;
  // The story items the server sent with the application; the ones the fit matched are shown by name.
  storyItems: StoryItem[];
  // The resume under review, if there is one: matched lines it does not show are marked.
  resume?: ResumeBody | null;
};

function BulletList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="mb-1 text-sm font-medium">{title}</h3>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function FitSummary({ fit, storyItems, resume = null }: FitSummaryProps) {
  const { t } = useTranslation();

  if (fit === null) {
    return (
      <Card title={t("common:fit.title")}>
        <p className="text-sm text-muted">{t("common:fit.notScored")}</p>
      </Card>
    );
  }

  const onResume = resume === null ? null : idsOnResume(resume);
  const matchedTexts = storyItems
    .filter((item) => fit.matchedItemIds.includes(item.id))
    .map((item) => (onResume === null || onResume.has(item.id) ? item.data.text : `${item.data.text} ${t("common:fit.notOnResume")}`));

  return (
    <Card title={t("common:fit.title")}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-3xl font-semibold" aria-label={t("common:fit.scoreLabel", { score: fit.score })}>
            {fit.score}
            <span aria-hidden="true" className="ml-1 text-sm font-normal text-muted">
              / 100
            </span>
          </p>
          <BandBadge band={fit.band} />
        </div>

        <p className="text-sm">{fit.reason}</p>

        {fit.hardSkip !== null && (
          <p className="text-sm text-flag">{t("common:fit.hardSkip", { reason: fit.hardSkip })}</p>
        )}

        {fit.flags.length > 0 && (
          <div>
            <h3 className="mb-1 text-sm font-medium">{t("common:fit.flags")}</h3>
            <ul className="flex flex-wrap gap-2">
              {fit.flags.map((flag) => (
                <li key={flag}>
                  <Badge tone="amber">
                    <TriangleAlert aria-hidden="true" className="size-3" />
                    {flag}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}

        <BulletList title={t("common:fit.gaps")} items={fit.gaps} />
        <BulletList title={t("common:fit.matched")} items={matchedTexts} />
      </div>
    </Card>
  );
}

function idsOnResume(body: ResumeBody): Set<string> {
  const ids = new Set<string>(body.skills.map((skill) => skill.src));
  if (body.headline !== null) ids.add(body.headline.src);
  if (body.summary !== undefined && body.summary !== null) ids.add(body.summary.src);
  for (const entry of [...body.sections.experience, ...body.sections.projects]) {
    ids.add(entry.src);
    for (const bullet of entry.bullets) ids.add(bullet.src);
  }
  return ids;
}
