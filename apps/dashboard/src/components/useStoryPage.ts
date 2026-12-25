// What the person is doing on the Your story page right now: what they left out (kept in its place with Undo until the
// page is closed), which forms are open, and where the keyboard focus goes when a button they pressed disappears.
// Spec: docs/superpowers/specs/2026-12-24-one-page-story-check-design.md (rules 3 to 5).
import type { RestoreStoryItemsRequest, StoryItem } from "@jobgoblin/schemas";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useRejectStoryItems, useRestoreStoryItems } from "@/api/story";
import { nameWithOrganization } from "@/lib/storyGroups";

// How an item left out on this page gets back: the status it had, and the item whose Undo brings it back (its job,
// when the whole job was left out).
type LeftOut = { status: "pending" | "confirmed"; undoneWith: string };

export type StoryPageControls = {
  leaveOut: (item: StoryItem) => void;
  undo: (item: StoryItem) => void;
  bringBack: (item: StoryItem) => void;
  isLeftOutHere: (itemId: string) => boolean;
  openForm: (formKey: string) => void;
  cancelForm: (formKey: string) => void;
  // After a save. An item can have two forms open, in the lines to check and in its place; both are done.
  finishForms: (item: StoryItem) => void;
  isFormOpen: (formKey: string) => boolean;
  // The words of the line that a suggested change would replace, or null.
  replacedWords: (item: StoryItem) => string | null;
  // The form or item whose button takes the focus.
  focusKey: string | null;
};

// The key of an item's form in the lines to check. The form in the item's place has the item's id as its key.
export function checkFormKey(itemId: string): string {
  return `check:${itemId}`;
}

export type StoryPageState = {
  controls: StoryPageControls;
  keptInPlace: ReadonlySet<string>;
  hasOpenForm: boolean;
  announcement: string; // for screen readers: what just happened
  error: unknown;
};

export function useStoryPage(items: readonly StoryItem[]): StoryPageState {
  const { t } = useTranslation();
  const rejectItems = useRejectStoryItems();
  const restoreItems = useRestoreStoryItems();
  const [leftOutHere, setLeftOutHere] = useState<ReadonlyMap<string, LeftOut>>(new Map());
  const [openForms, setOpenForms] = useState<ReadonlySet<string>>(new Set());
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  function forget(itemIds: readonly string[]): void {
    setLeftOutHere((current) => new Map([...current].filter(([id]) => !itemIds.includes(id))));
  }

  function closeForms(formKeys: readonly string[], nextFocusKey: string | null): void {
    setOpenForms((current) => new Set([...current].filter((key) => !formKeys.includes(key))));
    setFocusKey(nextFocusKey);
  }

  // The same rule as the server's: a job takes along the lines that are not left out already.
  // These wait for the request themselves: a callback given to mutate is only called for the latest of two quick presses.
  async function leaveOut(item: StoryItem): Promise<void> {
    const leaving = items.filter((other) => other.status !== "rejected" && (other.id === item.id || other.parentId === item.id));
    const entries = leaving.map((other): [string, LeftOut] => [
      other.id,
      { status: other.status === "confirmed" ? "confirmed" : "pending", undoneWith: item.id },
    ]);
    setLeftOutHere((current) => new Map([...current, ...entries]));
    closeForms(leaving.flatMap((other) => [other.id, checkFormKey(other.id)]), null);
    setAnnouncement(t("story:announce.leftOut", { name: nameWithOrganization(item) }));
    try {
      await rejectItems.mutateAsync([item.id]);
    } catch {
      forget(leaving.map((other) => other.id)); // still in the story; `error` says what went wrong
    }
  }

  async function undo(item: StoryItem): Promise<void> {
    const returning = [...leftOutHere].filter(([, entry]) => entry.undoneWith === item.id).map(([id, entry]) => ({ id, status: entry.status }));
    if (returning.length === 0) return;
    if (await restore(returning)) {
      forget(returning.map((entry) => entry.id));
      welcomeBack(item);
    }
  }

  // From the list of what was left out earlier: it waits to be confirmed again, a job together with its lines.
  async function bringBack(item: StoryItem): Promise<void> {
    const returning = items.filter((other) => other.status === "rejected" && (other.id === item.id || other.parentId === item.id));
    if (await restore(returning.map((other) => ({ id: other.id, status: "pending" })))) welcomeBack(item);
  }

  async function restore(returning: RestoreStoryItemsRequest["items"]): Promise<boolean> {
    try {
      await restoreItems.mutateAsync(returning);
      return true;
    } catch {
      return false; // `error` says what went wrong
    }
  }

  function welcomeBack(item: StoryItem): void {
    setFocusKey(item.id);
    setAnnouncement(t("story:announce.back", { name: nameWithOrganization(item) }));
  }

  function replacedWords(item: StoryItem): string | null {
    const original = item.editOf == null ? undefined : items.find((other) => other.id === item.editOf);
    return original === undefined || original.status === "rejected" ? null : original.data.text;
  }

  return {
    controls: {
      leaveOut: (item) => void leaveOut(item),
      undo: (item) => void undo(item),
      bringBack: (item) => void bringBack(item),
      isLeftOutHere: (itemId) => leftOutHere.has(itemId),
      openForm: (formKey) => setOpenForms((current) => new Set([...current, formKey])),
      cancelForm: (formKey) => closeForms([formKey], formKey),
      finishForms: (item) => closeForms([item.id, checkFormKey(item.id)], item.id),
      isFormOpen: (formKey) => openForms.has(formKey),
      replacedWords,
      focusKey,
    },
    keptInPlace: new Set(leftOutHere.keys()),
    hasOpenForm: openForms.size > 0,
    announcement,
    error: rejectItems.error ?? restoreItems.error,
  };
}
