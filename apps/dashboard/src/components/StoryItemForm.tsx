// Edit one item of Your story in place, or leave it out. What is typed is checked before it is sent, so a badly
// written date is flagged next to its box (lib/storyItemDraft.ts).
import type { StoryItem } from "@jobgoblin/schemas";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useUpdateStoryItem } from "@/api/story";
import { nameWithOrganization } from "@/lib/storyGroups";
import { draftFrom, readDraft, type StoryItemDraft, type StoryItemDraftErrors } from "@/lib/storyItemDraft";
import { ErrorNotice } from "./ErrorNotice";
import { StoryItemFields } from "./StoryItemFields";
import { Button } from "./ui/Button";

type StoryItemFormProps = {
  item: StoryItem;
  onSaved: () => void;
  onCancel: () => void;
  onLeaveOut: () => void;
};

export function StoryItemForm({ item, onSaved, onCancel, onLeaveOut }: StoryItemFormProps) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement>(null);
  const updateItem = useUpdateStoryItem();
  const [draft, setDraft] = useState<StoryItemDraft>(() => draftFrom(item));
  const [errors, setErrors] = useState<StoryItemDraftErrors>({});

  // The button that opened the form is gone, so the focus moves to the first box.
  useEffect(() => formRef.current?.querySelector<HTMLElement>("input, textarea")?.focus(), []);

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    const read = readDraft(draft, item.kind, t);
    if ("errors" in read) {
      setErrors(read.errors);
      return;
    }
    setErrors({});
    // The group a skill was listed under has no box here, so it is kept as it was.
    const data = { ...read.data, category: item.data.category };
    try {
      await updateItem.mutateAsync({ itemId: item.id, changes: { data, keywords: item.keywords } });
    } catch {
      return; // the notice under the form says what went wrong
    }
    // Not an onSuccess of mutate: a line put right leaves "to check" as it is saved, this form goes with it, and the
    // callback of a form that is gone is never called. The page would wait for an open form that isn't there.
    onSaved();
  }

  return (
    <form ref={formRef} onSubmit={(event) => void save(event)} className="space-y-3">
      <StoryItemFields kind={item.kind} draft={draft} errors={errors} onChange={(field, value) => setDraft((current) => ({ ...current, [field]: value }))} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="small" disabled={updateItem.isPending}>
          {t("common:actions.save")}
        </Button>
        <Button size="small" variant="tertiary" onClick={onCancel}>
          {t("common:actions.cancel")}
        </Button>
        <Button size="small" variant="danger-quiet" aria-label={t("story:leaveOutLabel", { name: nameWithOrganization(item) })} onClick={onLeaveOut}>
          {t("story:leaveOut")}
        </Button>
      </div>
      <ErrorNotice error={updateItem.error} />
    </form>
  );
}
