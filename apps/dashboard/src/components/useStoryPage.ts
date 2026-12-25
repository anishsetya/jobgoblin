// What the person is doing on the Your story page right now: what they left out (kept in its place with Undo until the
// page is closed), which forms are open, and where the keyboard focus goes when a button they pressed disappears.
// Spec: docs/superpowers/specs/2026-12-24-one-page-story-check-design.md (rules 3 to 5).
import type { StoryItem } from "@jobgoblin/schemas";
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
  closeForm: (formKey: string) => void;
  isFormOpen: (formKey: string) => boolean;
  // The form or item whose button takes the focus as it appears again.
  focusKey: string | null;
};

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

  function closeForm(formKey: string): void {
    setOpenForms((current) => new Set([...current].filter((key) => key !== formKey)));
    setFocusKey(formKey);
  }

  // The same rule as the server's: a job takes along the lines that are not left out already.
  function leaveOut(item: StoryItem): void {
    const leaving = items.filter((other) => other.status !== "rejected" && (other.id === item.id || other.parentId === item.id));
    const entries = leaving.map((other): [string, LeftOut] => [
      other.id,
      { status: other.status === "confirmed" ? "confirmed" : "pending", undoneWith: item.id },
    ]);
    setLeftOutHere((current) => new Map([...current, ...entries]));
    setOpenForms((current) => new Set([...current].filter((key) => !leaving.some((other) => key.endsWith(other.id)))));
    setAnnouncement(t("story:announce.leftOut", { name: nameWithOrganization(item) }));
    rejectItems.mutate([item.id], { onError: () => forget(leaving.map((other) => other.id)) });
  }

  function undo(item: StoryItem): void {
    const returning = [...leftOutHere].filter(([, entry]) => entry.undoneWith === item.id).map(([id, entry]) => ({ id, status: entry.status }));
    if (returning.length === 0) return;
    restoreItems.mutate(returning, {
      onSuccess: () => {
        forget(returning.map((entry) => entry.id));
        setFocusKey(item.id);
        setAnnouncement(t("story:announce.back", { name: nameWithOrganization(item) }));
      },
    });
  }

  // From the list of what was left out earlier: it waits to be confirmed again, a job together with its lines.
  function bringBack(item: StoryItem): void {
    const returning = items.filter((other) => other.status === "rejected" && (other.id === item.id || other.parentId === item.id));
    restoreItems.mutate(
      returning.map((other) => ({ id: other.id, status: "pending" })),
      { onSuccess: () => setAnnouncement(t("story:announce.back", { name: nameWithOrganization(item) })) },
    );
  }

  return {
    controls: {
      leaveOut,
      undo,
      bringBack,
      isLeftOutHere: (itemId) => leftOutHere.has(itemId),
      openForm: (formKey) => setOpenForms((current) => new Set([...current, formKey])),
      closeForm,
      isFormOpen: (formKey) => openForms.has(formKey),
      focusKey,
    },
    keptInPlace: new Set(leftOutHere.keys()),
    hasOpenForm: openForms.size > 0,
    announcement,
    error: rejectItems.error ?? restoreItems.error,
  };
}
