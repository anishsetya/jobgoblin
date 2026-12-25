// Your story as the person edits it: list, add, edit, confirm, reject. Nothing reaches a resume until the
// person confirms it, and an edited item goes back to pending, because a changed fact must be confirmed again.
// Truthfulness control: only the person can confirm an item; a run can only propose pending ones (storyProposals.ts).
// Spec: ARCHITECTURE.md sections 5.2 and 11 (/api/story).
import type {
  AddStoryItemRequest,
  EditStoryItemRequest,
  RestoreStoryItemsRequest,
  StoryItem,
  StoryItemKind,
  StoryItemStatus,
} from "@jobgoblin/schemas";
import {
  deleteSuggestedEdit,
  getSetting,
  getStoryItem,
  insertStoryItem,
  listStoryItems,
  makeSuggestedEditItsOwnLine,
  newId,
  setStoryItemStatus,
  updateStoryItem,
} from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { announceProfileChange, saveChangesSoon } from "./changes";
import { rebuildMasterResume } from "./masterResume";
import { invalid, notFound } from "./serviceError";

// Achievements hang under an experience or a project; every other kind stands alone.
const PARENT_KINDS: readonly StoryItemKind[] = ["experience", "project"];

export function listStory(ctx: ServerContext): StoryItem[] {
  return listStoryItems(ctx.db);
}

// An item the person types in themselves needs no second look: it is confirmed at once.
export function addStoryItem(ctx: ServerContext, request: AddStoryItemRequest): StoryItem {
  refuseWrongParent(ctx, request.kind, request.parentId);
  const now = ctx.now().toISOString();
  const item: StoryItem = {
    id: newId(),
    kind: request.kind,
    parentId: request.parentId,
    status: "confirmed",
    data: request.data,
    keywords: request.keywords,
    createdAt: now,
    updatedAt: now,
  };
  insertStoryItem(ctx.db, item);
  finishStoryChange(ctx);
  return item;
}

// Editing changes the facts, so the item goes back to pending until the person confirms it again.
export function editStoryItem(
  ctx: ServerContext,
  itemId: string,
  changes: EditStoryItemRequest,
): StoryItem {
  loadItemOrFail(ctx, itemId);
  const updatedAt = ctx.now().toISOString();
  const edited = ctx.db.transaction(() => {
    updateStoryItem(ctx.db, { id: itemId, data: changes.data, keywords: changes.keywords, updatedAt });
    return setStoryItemStatus(ctx.db, { id: itemId, status: "pending", updatedAt });
  });
  finishStoryChange(ctx);
  return edited ?? loadItemOrFail(ctx, itemId);
}

export function confirmStoryItem(ctx: ServerContext, itemId: string): StoryItem {
  const existing = loadItemOrFail(ctx, itemId);
  const confirmed = ctx.db.transaction(() => confirmOne(ctx, existing, ctx.now().toISOString()));
  finishStoryChange(ctx);
  return confirmed;
}

export function rejectStoryItem(ctx: ServerContext, itemId: string): StoryItem {
  rejectStoryItems(ctx, [itemId]);
  return loadItemOrFail(ctx, itemId);
}

// "Leave out": the items are never used. A job or project takes its lines with it, because a line belongs to one.
// Returns only what this call changed, so Undo never brings back something the person left out earlier.
export function rejectStoryItems(ctx: ServerContext, itemIds: readonly string[]): StoryItem[] {
  const asked = new Set(itemIds.map((itemId) => loadItemOrFail(ctx, itemId).id));
  const leaving = listStoryItems(ctx.db).filter(
    (item) => item.status !== "rejected" && (asked.has(item.id) || (item.parentId !== null && asked.has(item.parentId))),
  );
  return changeStatuses(ctx, leaving.map((item) => ({ item, status: "rejected" })));
}

// "Undo" and "Bring back": each left-out item gets the status it is given. A line can't stand without its job, so a
// job that was left out comes back with it, waiting: the person vouched for the line, not for the job.
// Items that were not left out stay as they are.
export function restoreStoryItems(ctx: ServerContext, items: RestoreStoryItemsRequest["items"]): StoryItem[] {
  const asked = new Set(items.map((item) => item.id));
  const returning = new Map<string, { item: StoryItem; status: StoryItemStatus }>();
  for (const { id, status } of items) {
    const item = loadItemOrFail(ctx, id);
    const parent = item.parentId === null ? null : getStoryItem(ctx.db, item.parentId);
    if (parent?.status === "rejected" && !asked.has(parent.id)) returning.set(parent.id, { item: parent, status: "pending" });
    if (item.status === "rejected") returning.set(id, { item, status });
  }
  return changeStatuses(ctx, [...returning.values()]);
}

// The items keep their updatedAt, because their words did not change: core's storyCheck.ts reads a newer one as "the
// person edited this", and a line Claude reworded has to stay pointed out after Leave out and Undo.
function changeStatuses(ctx: ServerContext, changes: readonly { item: StoryItem; status: StoryItemStatus }[]): StoryItem[] {
  if (changes.length === 0) return [];
  const changed = ctx.db.transaction(() =>
    changes.map(({ item, status }) => setStoryItemStatus(ctx.db, { id: item.id, status, updatedAt: item.updatedAt })),
  );
  finishStoryChange(ctx);
  return changed.filter((item) => item !== null);
}

// "Confirm all": every listed item that is still waiting, in one transaction and with one rebuild of the master
// resume, so confirming 20 items is one request instead of 20 (#4). Items already decided are left as they are.
export function confirmStoryItems(ctx: ServerContext, itemIds: readonly string[]): StoryItem[] {
  const items = itemIds.map((itemId) => loadItemOrFail(ctx, itemId));
  const updatedAt = ctx.now().toISOString();
  const confirmed = ctx.db.transaction(() =>
    items.filter((item) => item.status === "pending").map((item) => confirmOne(ctx, item, updatedAt)),
  );
  finishStoryChange(ctx);
  return confirmed;
}

// Confirming a suggested edit (a story run's better version of an existing line, #54) rewrites that line with the
// suggestion's words and facts, keeps it confirmed under its own id, and removes the suggestion. The person
// confirmed exactly this text, so it needs no second look. Returns the item that is now confirmed.
function confirmOne(ctx: ServerContext, item: StoryItem, updatedAt: string): StoryItem {
  const original = item.editOf == null ? null : getStoryItem(ctx.db, item.editOf);
  if (original === null || original.status === "rejected") {
    if (item.editOf != null) makeSuggestedEditItsOwnLine(ctx.db, item.id);
    return setStoryItemStatus(ctx.db, { id: item.id, status: "confirmed", updatedAt }) ?? item;
  }
  updateStoryItem(ctx.db, { id: original.id, data: item.data, keywords: item.keywords, updatedAt });
  const applied = setStoryItemStatus(ctx.db, { id: original.id, status: "confirmed", updatedAt }) ?? original;
  deleteSuggestedEdit(ctx.db, item.id);
  return applied;
}

function loadItemOrFail(ctx: ServerContext, itemId: string): StoryItem {
  const item = getStoryItem(ctx.db, itemId);
  if (item === null) throw notFound("item in Your story", "Reload Your story and try again.");
  return item;
}

function refuseWrongParent(ctx: ServerContext, kind: StoryItemKind, parentId: string | null): void {
  if (kind !== "achievement") {
    if (parentId !== null) {
      throw invalid("wrong-parent", `A ${kind} does not belong under another item.`, "Leave the parent empty.");
    }
    return;
  }
  const parent = parentId === null ? null : getStoryItem(ctx.db, parentId);
  if (parent === null || !PARENT_KINDS.includes(parent.kind)) {
    throw invalid(
      "wrong-parent",
      "An achievement must belong to an experience or a project.",
      "Choose the experience or project it belongs to.",
    );
  }
}

// Resumes and fits read Your story, so a change here also changes what Review can show.
function finishStoryChange(ctx: ServerContext): void {
  rebuildMasterAfterSetup(ctx);
  announceProfileChange(ctx);
  saveChangesSoon(ctx);
}

// The master resume is what tailoring starts from. Once setup is done it follows Your story, so an
// achievement confirmed later in Profile reaches the next resume instead of waiting for a setup that is over.
function rebuildMasterAfterSetup(ctx: ServerContext): void {
  if (!getSetting(ctx.db, "setupComplete")) return; // during setup, finishSetup builds it
  rebuildMasterResume(ctx);
}
