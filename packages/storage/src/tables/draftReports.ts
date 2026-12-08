// Table `draft_reports`: what the server noticed about each accepted resume draft (the Your story fingerprint it
// was made from, how full the page is, notes for the person). Drafting the same version again replaces it.
// Spec: ARCHITECTURE.md sections 7 and 8.4.
import { DraftReport, type DraftNote } from "@jobgoblin/schemas";
import type { Database } from "../database";
import { jsonColumn, toJson, type Row } from "../rows";

export function saveDraftReport(db: Database, report: DraftReport): void {
  const valid = DraftReport.parse(report);
  db.sqlite
    .prepare(
      `INSERT INTO draft_reports (application_id, version_id, story_version, page_fill, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (application_id, version_id) DO UPDATE SET
         story_version = excluded.story_version, page_fill = excluded.page_fill,
         notes = excluded.notes, created_at = excluded.created_at`,
    )
    .run(valid.applicationId, valid.versionId, valid.storyVersion, valid.pageFill, toJson(valid.notes), valid.createdAt);
}

export function getDraftReport(db: Database, applicationId: string, versionId: string): DraftReport | null {
  const row = db.sqlite
    .prepare("SELECT * FROM draft_reports WHERE application_id = ? AND version_id = ?")
    .get(applicationId, versionId);
  return row === undefined ? null : toDraftReport(row);
}

// Adds notes to a report that exists already (the reviewer's findings arrive after the draft was accepted).
export function addDraftNotes(db: Database, applicationId: string, versionId: string, notes: DraftNote[]): boolean {
  const existing = getDraftReport(db, applicationId, versionId);
  if (existing === null) return false;
  saveDraftReport(db, { ...existing, notes: [...existing.notes, ...notes] });
  return true;
}

function toDraftReport(row: Row): DraftReport {
  return DraftReport.parse({
    applicationId: row.application_id,
    versionId: row.version_id,
    storyVersion: row.story_version,
    pageFill: row.page_fill,
    notes: jsonColumn(row, "notes"),
    createdAt: row.created_at,
  });
}
