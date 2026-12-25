// The Jobgoblin wordmark: the name in lowercase with an accent dot after it. It is the whole brand: there is no
// mascot and no illustration (issue #61).
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

export function Wordmark({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <p className={cn("wordmark flex items-baseline gap-1", className)}>
      {t("common:wordmark")}
      <span aria-hidden="true" className="size-2.5 rounded-full bg-accent" />
    </p>
  );
}
