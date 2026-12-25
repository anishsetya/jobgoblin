// A fit score as a colored tile: the number, in the color of its band. The band's name stands next to it
// (BandBadge), so the color is never the only thing that says how good the fit is.
import type { Band } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

const COLORS_OF_BAND: Record<Band, string> = {
  apply: "bg-band-great text-band-great-text",
  stretch: "bg-band-stretch text-band-stretch-text",
  "long-shot": "bg-band-long-shot text-band-long-shot-text",
  skip: "bg-band-low text-band-low-text",
};

export function ScoreTile({ score, band }: { score: number; band: Band }) {
  const { t } = useTranslation();
  return (
    <span
      role="img"
      aria-label={t("common:fit.scoreLabel", { score })}
      className={cn("score inline-flex size-14 shrink-0 items-center justify-center rounded-tile", COLORS_OF_BAND[band])}
    >
      {score}
    </span>
  );
}
