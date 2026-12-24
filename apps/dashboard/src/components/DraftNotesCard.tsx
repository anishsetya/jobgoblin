// On Review: what the server noticed about this resume that did not stop it. How full the page is, why a page is
// short (Your story has nothing more to add), a number a line dropped, the reviewer's findings, and header parts
// that would print but are empty (location, LinkedIn, GitHub, a headline), each with where to fix it (#56, #57).
import type { DraftReport, ResumeHeaderGap } from "@jobgoblin/schemas";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Card } from "./ui/Card";

type DraftNotesCardProps = {
  report: DraftReport | null;
  headerGaps: ResumeHeaderGap[];
};

export function DraftNotesCard({ report, headerGaps }: DraftNotesCardProps) {
  const { t } = useTranslation();
  const notes = report?.notes ?? [];
  const contactGaps = headerGaps.filter((gap) => gap !== "headline");
  const lacksHeadline = headerGaps.includes("headline");
  if (report === null && headerGaps.length === 0) return null;

  return (
    <Card title={t("review:notes.title")}>
      <div className="space-y-3 text-sm">
        {report?.pageFill !== null && report?.pageFill !== undefined && (
          <p>{t("review:notes.fill", { percent: Math.round(report.pageFill * 100) })}</p>
        )}
        {notes.length > 0 && (
          <ul className="list-disc space-y-1 pl-5">
            {notes.map((note, index) => (
              <li key={`${note.code}-${index}`} className="wrap-anywhere">
                <span className="font-medium">{t(`review:notes.kind.${note.code}`)}</span> {note.message}
              </li>
            ))}
          </ul>
        )}
        {contactGaps.length > 0 && (
          <p>
            {t("review:notes.headerGaps", { parts: contactGaps.map((gap) => t(`review:notes.gap.${gap}`)).join(", ") })}{" "}
            <Link to="/profile/$tab" params={{ tab: "answers" }} className="underline">
              {t("review:notes.openAnswers", { count: contactGaps.length })}
            </Link>
          </p>
        )}
        {lacksHeadline && (
          <p>
            {t("review:notes.noHeadline")}{" "}
            <Link to="/profile/$tab" params={{ tab: "story" }} className="underline">
              {t("review:notes.openStory")}
            </Link>
          </p>
        )}
      </div>
    </Card>
  );
}
