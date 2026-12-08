// Table `story_interviews`: the person's answers about each job and project (#54), kept with the item they are
// about so the person can change them and ask for suggestions again. Spec: ARCHITECTURE.md sections 5.2 and 7.
import { StoryInterview, StoryInterviewAnswers } from "@jobgoblin/schemas";
import type { Database } from "../database";
import { jsonColumn, placeholders, toJson, type Row } from "../rows";

export function saveStoryInterview(db: Database, interview: { itemId: string; answers: StoryInterviewAnswers; updatedAt: string }): void {
  const answers = StoryInterviewAnswers.parse(interview.answers);
  db.sqlite
    .prepare(
      `INSERT INTO story_interviews (item_id, answers, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (item_id) DO UPDATE SET answers = excluded.answers, updated_at = excluded.updated_at`,
    )
    .run(interview.itemId, toJson(answers), interview.updatedAt);
}

export function listStoryInterviews(db: Database, itemIds: readonly string[]): StoryInterview[] {
  if (itemIds.length === 0) return [];
  const rows = db.sqlite.prepare(`SELECT * FROM story_interviews WHERE item_id IN (${placeholders(itemIds)})`).all(...itemIds);
  return rows.map(toStoryInterview);
}

function toStoryInterview(row: Row): StoryInterview {
  return StoryInterview.parse({ itemId: row.item_id, answers: jsonColumn(row, "answers"), updatedAt: row.updated_at });
}
