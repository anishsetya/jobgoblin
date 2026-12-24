-- The story interview (epic #58, #54): the person's answers about each job and project, a run's note on a story
-- item ("This describes the company, not your work"), a suggested edit of an existing item, and the new run
-- kind "story" that turns answers into suggestions. Spec: ARCHITECTURE.md sections 5.2, 7 and 10.

ALTER TABLE story_items ADD COLUMN note TEXT;
ALTER TABLE story_items ADD COLUMN edit_of TEXT REFERENCES story_items (id);

-- One row per experience or project the person answered questions about.
CREATE TABLE story_interviews (
  item_id    TEXT PRIMARY KEY REFERENCES story_items (id),
  answers    TEXT NOT NULL CHECK (json_valid(answers)),
  updated_at TEXT NOT NULL
) STRICT;

-- A CHECK can't be changed in place, so runs, run_tasks and questions are rebuilt with 'story' in their kind
-- lists: new tables, the rows copied over, the old tables dropped, the new ones renamed (which also points the
-- foreign keys at the new names). Foreign keys are checked once, when the migration commits.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE runs_new (
  id              TEXT PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN ('setup', 'hunt', 'paste', 'tailor', 'answers', 'ask', 'story')),
  status          TEXT NOT NULL CHECK (status IN ('queued', 'running', 'waiting', 'done', 'failed', 'blocked', 'interrupted', 'cancelled')),
  model           TEXT NOT NULL CHECK (model IN ('haiku', 'sonnet', 'opus')),
  input           TEXT NOT NULL CHECK (json_valid(input)),
  session_id      TEXT,
  pid             INTEGER,
  step            TEXT,
  progress_done   INTEGER NOT NULL DEFAULT 0,
  progress_total  INTEGER,
  outcome_message TEXT,
  result_text     TEXT,
  retry_of        TEXT REFERENCES runs_new (id),
  queued_at       TEXT NOT NULL,
  started_at      TEXT,
  ended_at        TEXT,
  dismissed_at    TEXT
) STRICT;
INSERT INTO runs_new SELECT * FROM runs;

CREATE TABLE run_tasks_new (
  run_id         TEXT NOT NULL REFERENCES runs_new (id),
  application_id TEXT NOT NULL REFERENCES applications (id),
  state          TEXT NOT NULL CHECK (state IN ('pending', 'done', 'failed', 'waiting')),
  note           TEXT,
  PRIMARY KEY (run_id, application_id)
) STRICT;
INSERT INTO run_tasks_new SELECT * FROM run_tasks;

CREATE TABLE questions_new (
  id             TEXT PRIMARY KEY,
  run_id         TEXT NOT NULL REFERENCES runs_new (id),
  run_kind       TEXT NOT NULL CHECK (run_kind IN ('setup', 'hunt', 'paste', 'tailor', 'answers', 'ask', 'story')),
  application_id TEXT NOT NULL REFERENCES applications (id),
  text           TEXT NOT NULL,
  answer         TEXT,
  asked_at       TEXT NOT NULL,
  answered_at    TEXT
) STRICT;
INSERT INTO questions_new SELECT * FROM questions;

DROP TABLE questions;
DROP TABLE run_tasks;
DROP TABLE runs;
ALTER TABLE runs_new RENAME TO runs;
ALTER TABLE run_tasks_new RENAME TO run_tasks;
ALTER TABLE questions_new RENAME TO questions;

CREATE INDEX runs_status ON runs (status, queued_at);
CREATE INDEX run_tasks_application ON run_tasks (application_id);
CREATE INDEX questions_application ON questions (application_id);
CREATE INDEX questions_open ON questions (asked_at) WHERE answer IS NULL;
