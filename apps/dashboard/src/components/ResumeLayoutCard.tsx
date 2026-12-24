// Profile > Main resume: which layout resumes print in. "Your own layout" copies the look of the resume the person
// uploaded (font, sizes, colors, spacing), read when they uploaded it; "Standard" is Jobgoblin's own template.
// Resumes already made keep the layout they were made with. A PDF can be given here to read its look only: its text
// is not imported and no run starts. Spec: ARCHITECTURE.md section 8.1.
import type { ResumeLayout } from "@jobgoblin/schemas";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useChooseResumeLayout, useResumeLayout, useUploadResumeLook } from "@/api/masterResume";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { RadioGroup } from "@/components/ui/RadioGroup";

export function ResumeLayoutCard() {
  const { t } = useTranslation();
  const layout = useResumeLayout();
  const choose = useChooseResumeLayout();
  const upload = useUploadResumeLook();
  const fileInput = useRef<HTMLInputElement>(null);

  if (layout.isPending || layout.isError) return null; // the rest of the tab still works without it

  const { style, unreadableReason } = layout.data;
  const chosen = choose.isPending && choose.variables !== undefined ? choose.variables : layout.data.layout;

  return (
    <Card title={t("profile:resumeLayout.title")} description={t("profile:resumeLayout.description")}>
      {style === null ? (
        <p className="text-sm text-muted">{unreadableReason ?? t("profile:resumeLayout.noStyle")}</p>
      ) : (
        <div className="space-y-3">
          <RadioGroup
            legend={t("profile:resumeLayout.legend")}
            value={chosen}
            onChange={(value) => choose.mutate(value as ResumeLayout)}
            options={[
              {
                value: "original",
                label: t("profile:resumeLayout.original"),
                hint: t("profile:resumeLayout.originalHint", { fileName: style.sourceFileName, font: style.style.font.family }),
              },
              { value: "standard", label: t("profile:resumeLayout.standard"), hint: t("profile:resumeLayout.standardHint") },
            ]}
          />
          {style.notes.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              {style.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-3">
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label={t("profile:resumeLayout.chooseFile")}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) upload.mutate(file);
            event.target.value = "";
          }}
        />
        <Button size="small" variant="secondary" disabled={upload.isPending} onClick={() => fileInput.current?.click()}>
          {upload.isPending ? t("profile:resumeLayout.reading") : style === null ? t("profile:resumeLayout.upload") : t("profile:resumeLayout.uploadAnother")}
        </Button>
        <p className="mt-1 text-xs text-muted">{t("profile:resumeLayout.uploadHint")}</p>
      </div>
      <ErrorNotice error={choose.error ?? upload.error} />
    </Card>
  );
}
