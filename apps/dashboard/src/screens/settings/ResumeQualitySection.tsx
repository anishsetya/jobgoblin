// Settings > Resume quality: whether a second reader (a Sonnet subagent) checks each tailored resume as the hiring
// manager would before it is saved (#57). Off by default, because it uses more of the person's Claude plan; the
// choice applies to tailoring runs queued from now on. Saved as soon as the box changes.
import type { SettingsResponse } from "@jobgoblin/schemas";
import { useTranslation } from "react-i18next";
import { useUpdateSettings } from "@/api/settings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";

export function ResumeQualitySection({ settings }: { settings: SettingsResponse }) {
  const { t } = useTranslation();
  const updateSettings = useUpdateSettings();

  return (
    <Card title={t("settings:quality.title")} description={t("settings:quality.description")}>
      <div className="space-y-3">
        <Checkbox
          label={t("settings:quality.reviewDrafts")}
          hint={t("settings:quality.reviewDraftsHint")}
          checked={settings.reviewDrafts}
          disabled={updateSettings.isPending}
          onChange={(event) => updateSettings.mutate({ reviewDrafts: event.target.checked })}
        />
        <ErrorNotice error={updateSettings.error} />
      </div>
    </Card>
  );
}
