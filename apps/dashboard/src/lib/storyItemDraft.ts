// What the boxes of the story item form hold, and how that becomes a StoryItemData. Shared by the edit form and
// "Add something missing", so a job typed by hand and a job read from a resume have the same boxes and checks.
// Spec: docs/superpowers/specs/2026-12-24-one-page-story-check-design.md (rules 5 and 6).
import { StoryItemData, type StoryItem, type StoryItemKind } from "@jobgoblin/schemas";
import type { TFunction } from "i18next";

export type StoryItemDraft = {
  text: string;
  title: string;
  organization: string;
  location: string;
  startDate: string;
  endDate: string;
  tools: string; // typed as "Python, Redis" and stored as a list
  numbers: string;
};
export type StoryItemDraftField = keyof StoryItemDraft;
export type StoryItemDraftErrors = Partial<Record<StoryItemDraftField, string>>;

// The boxes of each kind, in the order they are shown.
export const FIELDS_OF_KIND: Record<StoryItemKind, readonly StoryItemDraftField[]> = {
  experience: ["title", "organization", "location", "startDate", "endDate", "tools", "text"],
  project: ["title", "startDate", "endDate", "tools", "text"],
  education: ["title", "organization", "location", "startDate", "endDate", "text"],
  achievement: ["text", "tools", "numbers"],
  skill: ["text"],
  headline: ["text"],
  summary: ["text"],
};

export function emptyDraft(): StoryItemDraft {
  return { text: "", title: "", organization: "", location: "", startDate: "", endDate: "", tools: "", numbers: "" };
}

export function draftFrom(item: StoryItem): StoryItemDraft {
  const { data } = item;
  return {
    text: data.text,
    title: data.title ?? "",
    organization: data.organization ?? "",
    location: data.location ?? "",
    startDate: data.startDate ?? "",
    endDate: data.endDate ?? "",
    tools: data.tools.join(", "),
    numbers: data.numbers.join(", "),
  };
}

// The data to save, or what to say under each box that needs another look.
export function readDraft(typed: StoryItemDraft, kind: StoryItemKind, t: TFunction): { data: StoryItemData } | { errors: StoryItemDraftErrors } {
  const draft = onlyShownBoxes(typed, kind);
  const title = draft.title.trim();
  if (hasTitle(kind) && title === "") return { errors: { title: t("common:story.form.titleMissing") } };

  const parsed = StoryItemData.safeParse({
    text: draft.text.trim() === "" && hasTitle(kind) ? summaryFor(title, draft.organization.trim(), t) : draft.text.trim(),
    title: blankToUndefined(title),
    organization: blankToUndefined(draft.organization),
    location: blankToUndefined(draft.location),
    startDate: blankToUndefined(draft.startDate),
    endDate: /^\s*present\s*$/i.test(draft.endDate) ? "Present" : blankToUndefined(draft.endDate),
    tools: splitList(draft.tools),
    numbers: splitList(draft.numbers),
  });
  if (parsed.success) return { data: parsed.data };

  const errors: StoryItemDraftErrors = {};
  for (const issue of parsed.error.issues) errors[issue.path[0] as StoryItemDraftField] ??= issue.message;
  return { errors };
}

// In the dialog the kind can change after something was typed. A box that is not shown can't be put right, so it must
// neither be saved nor stop the save.
function onlyShownBoxes(typed: StoryItemDraft, kind: StoryItemKind): StoryItemDraft {
  const draft = emptyDraft();
  for (const field of FIELDS_OF_KIND[kind]) draft[field] = typed[field];
  return draft;
}

function hasTitle(kind: StoryItemKind): boolean {
  return FIELDS_OF_KIND[kind].includes("title");
}

function summaryFor(title: string, organization: string, t: TFunction): string {
  return organization === "" ? title : t("common:story.form.titleAt", { title, organization });
}

function blankToUndefined(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed === "" ? undefined : trimmed;
}

function splitList(text: string): string[] {
  return text
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}
