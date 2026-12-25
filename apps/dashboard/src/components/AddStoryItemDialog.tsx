// "Add to your story": anything a resume can hold, from a whole job to one skill (#81, #86).
// Things the person adds themselves are theirs to vouch for; they still appear in the list to be edited or left out.
import type { StoryItem, StoryItemKind } from "@jobgoblin/schemas";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAddStoryItem } from "@/api/story";
import { nameWithOrganization } from "@/lib/storyGroups";
import { emptyDraft, readDraft, type StoryItemDraft, type StoryItemDraftErrors } from "@/lib/storyItemDraft";
import { ErrorNotice } from "./ErrorNotice";
import { StoryItemFields } from "./StoryItemFields";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { Field } from "./ui/Field";
import { Select } from "./ui/Select";

const ADDABLE_KINDS: readonly StoryItemKind[] = ["experience", "achievement", "skill", "project", "education", "headline", "summary"];

type AddStoryItemDialogProps = {
  items: StoryItem[];
  // The words on the button that opens the dialog, and the kind chosen when it opens.
  openLabel?: string;
  initialKind?: StoryItemKind;
};

export function AddStoryItemDialog({ items, openLabel, initialKind = "skill" }: AddStoryItemDialogProps) {
  const { t } = useTranslation();
  const addItem = useAddStoryItem();
  const [isOpen, setIsOpen] = useState(false);
  const [kind, setKind] = useState<StoryItemKind>(initialKind);
  const [draft, setDraft] = useState<StoryItemDraft>(emptyDraft);
  const [errors, setErrors] = useState<StoryItemDraftErrors>({});
  const [parentId, setParentId] = useState("");

  // An achievement belongs under a job or project that has not been left out.
  const parents = items.filter((item) => (item.kind === "experience" || item.kind === "project") && item.status !== "rejected");
  const needsParent = kind === "achievement";

  function open(): void {
    setKind(initialKind);
    setErrors({});
    setIsOpen(true);
  }

  function close(): void {
    setIsOpen(false);
    addItem.reset();
  }

  function save(event: FormEvent): void {
    event.preventDefault();
    const read = readDraft(draft, kind, t);
    if ("errors" in read) {
      setErrors(read.errors);
      return;
    }
    setErrors({});
    addItem.mutate(
      { kind, parentId: needsParent ? parentId : null, data: read.data, keywords: [] },
      {
        onSuccess: () => {
          setDraft(emptyDraft());
          close();
        },
      },
    );
  }

  return (
    <>
      <Button onClick={open}>{openLabel ?? t("common:story.add.open")}</Button>
      <Dialog
        open={isOpen}
        onOpenChange={(next) => (next ? open() : close())}
        title={t("common:story.add.title")}
        description={t("common:story.add.description")}
        footer={
          <>
            <Button onClick={close}>{t("common:actions.cancel")}</Button>
            <Button type="submit" form="add-story-item" variant="primary" disabled={(needsParent && parentId === "") || addItem.isPending}>
              {t("common:story.add.save")}
            </Button>
          </>
        }
      >
        <form id="add-story-item" onSubmit={save} className="space-y-4">
          <Field label={t("common:story.add.kind")}>
            {(control) => (
              <Select {...control} value={kind} onChange={(event) => setKind(event.target.value as StoryItemKind)}>
                {ADDABLE_KINDS.map((option) => (
                  <option key={option} value={option}>
                    {t(`common:story.kind.${option}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {needsParent && (
            <Field label={t("common:story.add.parent")}>
              {(control) => (
                <Select {...control} value={parentId} onChange={(event) => setParentId(event.target.value)}>
                  <option value="">{t("common:story.add.chooseParent")}</option>
                  {parents.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {nameWithOrganization(parent)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <StoryItemFields kind={kind} draft={draft} errors={errors} onChange={(field, value) => setDraft((current) => ({ ...current, [field]: value }))} />
          <ErrorNotice error={addItem.error} />
        </form>
      </Dialog>
    </>
  );
}
