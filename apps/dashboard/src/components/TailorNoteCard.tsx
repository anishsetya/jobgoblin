// On Review: what the latest tailor run said about this resume (#32). After a request edit, the person's words and
// what was done and not done ("Rust was not added: Your story has no Rust item"), with a way to add what was
// missing. The run's note used to be stored but never shown, so a partly met edit looked fully done.
import type { TailorRunNote } from "@jobgoblin/schemas";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Card } from "./ui/Card";

export function TailorNoteCard({ note }: { note: TailorRunNote | null }) {
  const { t } = useTranslation();
  if (note === null) return null;

  return (
    <Card title={t("review:tailorNote.title")}>
      <div className="space-y-2 text-sm">
        {note.request === "edit" && note.editNote !== null && (
          <p className="wrap-anywhere">
            <span className="font-medium">{t("review:tailorNote.youAsked")}</span> “{note.editNote}”
          </p>
        )}
        {note.request === "remake" && <p>{t("review:tailorNote.remade")}</p>}
        {note.note !== null && (
          <p className="wrap-anywhere">
            <span className="font-medium">{t("review:tailorNote.itSaid")}</span> {note.note}
          </p>
        )}
        {note.request === "edit" && (
          <p className="text-muted">
            {t("review:tailorNote.missing")}{" "}
            <Link to="/profile/$tab" params={{ tab: "story" }} className="underline">
              {t("review:tailorNote.addToStory")}
            </Link>
          </p>
        )}
      </div>
    </Card>
  );
}
