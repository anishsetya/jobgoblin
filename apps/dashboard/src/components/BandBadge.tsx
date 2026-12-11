// A fit band as a label: Great match, Worth a stretch, Long shot or Low fit. Each band has one color, the same
// as its score tile (ScoreTile).
import type { Band } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { Badge } from "./ui/Badge";

const TONE_OF_BAND = {
  apply: "band-great",
  stretch: "band-stretch",
  "long-shot": "band-long-shot",
  skip: "band-low",
} as const satisfies Record<Band, string>;

export function BandBadge({ band }: { band: Band }) {
  const { t } = useTranslation();
  return <Badge tone={TONE_OF_BAND[band]}>{t(`common:band.${band}`)}</Badge>;
}
