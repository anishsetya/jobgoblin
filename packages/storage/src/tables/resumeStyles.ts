// Tables `resume_styles` and `resume_layout`: the look read from each resume the person uploaded, and which layout
// new resumes use. A style holds no text from the resume, only its page, font, sizes, colors and spacing.
// Spec: ARCHITECTURE.md sections 7 and 8.1.
import { ResumeLayout, ResumeStyle, StoredResumeStyle } from "@jobgoblin/schemas";
import { atomically, type Database } from "../database";
import { sha256OfBytes } from "../hash";
import { jsonColumn, textColumn, textOrNullColumn, toJson, type Row } from "../rows";

function toStoredStyle(row: Row): StoredResumeStyle {
  return StoredResumeStyle.parse({
    id: textColumn(row, "id"),
    style: jsonColumn(row, "style"),
    sourceFileName: textColumn(row, "source_file_name"),
    notes: jsonColumn(row, "notes"),
    createdAt: textColumn(row, "created_at"),
  });
}

// The id of a style: the SHA-256 of its JSON (keys in the schema's order), so the same look read twice is stored once.
export function resumeStyleId(style: ResumeStyle): string {
  return sha256OfBytes(new TextEncoder().encode(toJson(ResumeStyle.parse(style))));
}

export function getResumeStyle(db: Database, id: string): StoredResumeStyle | null {
  const row = db.sqlite.prepare("SELECT * FROM resume_styles WHERE id = ?").get(id);
  return row === undefined ? null : toStoredStyle(row);
}

export type ResumeLayoutState = {
  layout: ResumeLayout;
  style: StoredResumeStyle | null; // read from the newest upload; null when it had no readable look
  unreadableReason: string | null;
};

// No row yet: the standard layout and no style.
export function getResumeLayout(db: Database): ResumeLayoutState {
  const row = db.sqlite.prepare("SELECT layout, style_id, unreadable_reason FROM resume_layout WHERE id = 1").get();
  if (row === undefined) return { layout: "standard", style: null, unreadableReason: null };
  const styleId = textOrNullColumn(row, "style_id");
  return {
    layout: ResumeLayout.parse(row.layout),
    style: styleId === null ? null : getResumeStyle(db, styleId),
    unreadableReason: textOrNullColumn(row, "unreadable_reason"),
  };
}

export type UploadedLook =
  | { ok: true; style: ResumeStyle; notes: string[]; sourceFileName: string }
  | { ok: false; reason: string };

// After an upload: stores the look read from it and makes it the current style. A readable look switches new
// resumes to the original layout (the person can switch back); an unreadable one leaves the standard layout.
export function saveUploadedLook(db: Database, look: UploadedLook, at: string): StoredResumeStyle | null {
  return atomically(db, () => {
    if (!look.ok) {
      writeLayout(db, { layout: "standard", styleId: null, unreadableReason: look.reason }, at);
      return null;
    }
    const style = ResumeStyle.parse(look.style);
    const id = resumeStyleId(style);
    db.sqlite
      .prepare(
        `INSERT INTO resume_styles (id, style, source_file_name, notes, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET source_file_name = excluded.source_file_name, notes = excluded.notes`,
      )
      .run(id, toJson(style), look.sourceFileName, toJson(look.notes), at);
    writeLayout(db, { layout: "original", styleId: id, unreadableReason: null }, at);
    return getResumeStyle(db, id);
  });
}

// The person's choice. "original" needs a style; without one the choice is refused by the caller.
export function setResumeLayoutChoice(db: Database, layout: ResumeLayout, at: string): void {
  const current = getResumeLayout(db);
  writeLayout(db, { layout, styleId: current.style?.id ?? null, unreadableReason: current.unreadableReason }, at);
}

function writeLayout(db: Database, value: { layout: ResumeLayout; styleId: string | null; unreadableReason: string | null }, at: string): void {
  db.sqlite
    .prepare(
      `INSERT INTO resume_layout (id, layout, style_id, unreadable_reason, updated_at) VALUES (1, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET layout = excluded.layout, style_id = excluded.style_id,
         unreadable_reason = excluded.unreadable_reason, updated_at = excluded.updated_at`,
    )
    .run(value.layout, value.styleId, value.unreadableReason, at);
}
