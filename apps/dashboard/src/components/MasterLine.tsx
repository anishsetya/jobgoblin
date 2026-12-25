// One line of the main resume with what the person can do to it: pin (always keep), hide (never use), and move
// up or down within its list. A line that is not on the page right now can be pinned to bring it back. #55.
import { useTranslation } from "react-i18next";
import { Button } from "./ui/Button";

type MasterLineProps = {
  text: string;
  isPinned: boolean;
  isOnPage: boolean;
  disabled: boolean;
  onTogglePin: () => void;
  onHide: () => void;
  onMove?: (direction: "up" | "down") => void; // left out for a line that is not on the page
  canMoveUp?: boolean;
  canMoveDown?: boolean;
};

export function MasterLine(props: MasterLineProps) {
  const { t } = useTranslation();
  const { text, isPinned, isOnPage, disabled, onTogglePin, onHide, onMove } = props;

  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-2">
      <p className={isOnPage ? "min-w-0 flex-1 text-sm" : "min-w-0 flex-1 text-sm text-muted"}>
        {isPinned && <span className="mr-2 text-xs font-bold text-accent-text">{t("profile:mainResume.pinnedBadge")}</span>}
        {!isOnPage && <span className="mr-2 text-xs font-bold">{t("profile:mainResume.notOnPageBadge")}</span>}
        {text}
      </p>
      <div className="flex shrink-0 flex-wrap gap-1">
        {onMove !== undefined && (
          <>
            <Button size="small" variant="tertiary" disabled={disabled || props.canMoveUp !== true} onClick={() => onMove("up")} aria-label={t("profile:mainResume.moveUpLabel", { text })}>
              {t("profile:mainResume.moveUp")}
            </Button>
            <Button size="small" variant="tertiary" disabled={disabled || props.canMoveDown !== true} onClick={() => onMove("down")} aria-label={t("profile:mainResume.moveDownLabel", { text })}>
              {t("profile:mainResume.moveDown")}
            </Button>
          </>
        )}
        <Button size="small" variant="tertiary" disabled={disabled} onClick={onTogglePin} aria-label={t(isPinned ? "profile:mainResume.unpinLabel" : isOnPage ? "profile:mainResume.pinLabel" : "profile:mainResume.bringBackLabel", { text })}>
          {t(isPinned ? "profile:mainResume.unpin" : isOnPage ? "profile:mainResume.pin" : "profile:mainResume.bringBack")}
        </Button>
        <Button size="small" variant="danger-quiet" disabled={disabled} onClick={onHide} aria-label={t("profile:mainResume.hideLabel", { text })}>
          {t("profile:mainResume.hide")}
        </Button>
      </div>
    </li>
  );
}
