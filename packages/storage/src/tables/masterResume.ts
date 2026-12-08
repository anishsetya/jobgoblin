// Tables `master_resume` and `master_preferences`: the default one-page resume, a selection from Your story, and
// the person's pins, hides and order that shape it. Review compares every tailored resume against the master.
// There is at most one row in each.
// Spec: ARCHITECTURE.md sections 6 (buildMasterResume, decision D7) and 7.
import { MasterPreferences, ResumeBody } from "@jobgoblin/schemas";
import type { Database } from "../database";
import { jsonColumn, toJson } from "../rows";

export type MasterResume = { body: ResumeBody; updatedAt: string };

export function getMasterResume(db: Database): MasterResume | null {
  const row = db.sqlite.prepare("SELECT body, updated_at FROM master_resume WHERE id = 1").get();
  if (row === undefined) return null;
  return { body: ResumeBody.parse(jsonColumn(row, "body")), updatedAt: String(row.updated_at) };
}

export function saveMasterResume(db: Database, body: ResumeBody, updatedAt: string): void {
  const validBody = ResumeBody.parse(body);
  db.sqlite
    .prepare(
      `INSERT INTO master_resume (id, body, updated_at) VALUES (1, ?, ?)
       ON CONFLICT (id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
    )
    .run(toJson(validBody), updatedAt);
}

// The person's preferences, or none chosen yet.
export function getMasterPreferences(db: Database): MasterPreferences {
  const row = db.sqlite.prepare("SELECT data FROM master_preferences WHERE id = 1").get();
  return MasterPreferences.parse(row === undefined ? {} : jsonColumn(row, "data"));
}

export function saveMasterPreferences(db: Database, preferences: MasterPreferences, updatedAt: string): void {
  const valid = MasterPreferences.parse(preferences);
  db.sqlite
    .prepare(
      `INSERT INTO master_preferences (id, data, updated_at) VALUES (1, ?, ?)
       ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    )
    .run(toJson(valid), updatedAt);
}
