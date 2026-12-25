// Table `story_items`: Your story, everything the person has confirmed about themselves.
// Only confirmed items may reach a resume; this module just stores and finds them.
// Spec: ARCHITECTURE.md sections 5.2 and 7.
import { StoryItem, StoryItemData, type StoryItemStatus } from "@jobgoblin/schemas";
import type { Database } from "../database";
import { jsonColumn, placeholders, toJson, type Row } from "../rows";

function toStoryItem(row: Row): StoryItem {
  return StoryItem.parse({
    id: row.id,
    kind: row.kind,
    parentId: row.parent_id,
    status: row.status,
    data: jsonColumn(row, "data"),
    keywords: jsonColumn(row, "keywords"),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // Set only when there is one, so an ordinary item reads back exactly as it was saved.
    ...(row.note === null || row.note === undefined ? {} : { note: row.note }),
    ...(row.edit_of === null || row.edit_of === undefined ? {} : { editOf: row.edit_of }),
  });
}

// Insert a parent (experience or project) before its achievements: parent_id is a foreign key.
export function insertStoryItem(db: Database, item: StoryItem): void {
  const valid = StoryItem.parse(item);
  db.sqlite
    .prepare(
      `INSERT INTO story_items (id, kind, parent_id, status, data, keywords, created_at, updated_at, note, edit_of)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      valid.id, valid.kind, valid.parentId, valid.status, toJson(valid.data), toJson(valid.keywords),
      valid.createdAt, valid.updatedAt, valid.note ?? null, valid.editOf ?? null,
    );
}

export function getStoryItem(db: Database, id: string): StoryItem | null {
  const row = db.sqlite.prepare("SELECT * FROM story_items WHERE id = ?").get(id);
  return row === undefined ? null : toStoryItem(row);
}

// Oldest first, which keeps a parent ahead of the achievements that were proposed with it.
export function listStoryItems(db: Database): StoryItem[] {
  const rows = db.sqlite.prepare("SELECT * FROM story_items ORDER BY created_at, rowid").all();
  return rows.map(toStoryItem);
}

export function listStoryItemsByStatus(db: Database, status: StoryItemStatus): StoryItem[] {
  const rows = db.sqlite
    .prepare("SELECT * FROM story_items WHERE status = ? ORDER BY created_at, rowid")
    .all(status);
  return rows.map(toStoryItem);
}

// For screens that show only the items a resume cites or a fit matched. Unknown ids are simply absent.
export function listStoryItemsByIds(db: Database, ids: readonly string[]): StoryItem[] {
  if (ids.length === 0) return [];
  const rows = db.sqlite
    .prepare(`SELECT * FROM story_items WHERE id IN (${placeholders(ids)}) ORDER BY created_at, rowid`)
    .all(...ids);
  return rows.map(toStoryItem);
}

export type StoryItemEdit = { id: string; data: StoryItemData; keywords: string[]; updatedAt: string };

// The person edits the words of an item. Returns the updated item, or null when there is no such item.
// A run's note was about the old words, so it goes.
// Kind, parent and status do not change here: confirming or dropping goes through setStoryItemStatus.
export function updateStoryItem(db: Database, edit: StoryItemEdit): StoryItem | null {
  const validData = StoryItemData.parse(edit.data);
  db.sqlite
    .prepare("UPDATE story_items SET data = ?, keywords = ?, updated_at = ?, note = NULL WHERE id = ?")
    .run(toJson(validData), toJson(edit.keywords), edit.updatedAt, edit.id);
  return getStoryItem(db, edit.id);
}

export type StoryItemStatusChange = { id: string; status: StoryItemStatus; updatedAt: string };

export function setStoryItemStatus(db: Database, change: StoryItemStatusChange): StoryItem | null {
  db.sqlite
    .prepare("UPDATE story_items SET status = ?, updated_at = ? WHERE id = ?")
    .run(change.status, change.updatedAt, change.id);
  return getStoryItem(db, change.id);
}

// A suggested edit whose original the person left out becomes an ordinary line, which every screen shows.
export function makeSuggestedEditItsOwnLine(db: Database, id: string): void {
  db.sqlite.prepare("UPDATE story_items SET edit_of = NULL WHERE id = ?").run(id);
}

// A suggested edit is removed once it has been applied to the item it improves (or that item is gone).
// Only a pending suggestion with no achievements under it can be removed, so nothing a resume uses goes away.
export function deleteSuggestedEdit(db: Database, id: string): void {
  db.sqlite.prepare("DELETE FROM story_items WHERE id = ? AND edit_of IS NOT NULL AND status = 'pending'").run(id);
}
