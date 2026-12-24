-- The person's own resume layout, and a summary kept apart from the headline. Spec: ARCHITECTURE.md sections 7
-- and 8.1.
--
-- resume_styles: the look read from each resume the person uploaded (never its text, never the file). The id is
-- the SHA-256 of the style, and a resume version names the style it was printed with, so it prints the same way
-- after the person uploads a new resume.
CREATE TABLE resume_styles (
  id               TEXT PRIMARY KEY,
  style            TEXT NOT NULL CHECK (json_valid(style)),
  source_file_name TEXT NOT NULL,
  notes            TEXT NOT NULL CHECK (json_valid(notes)),
  created_at       TEXT NOT NULL
) STRICT;

-- Which layout new resumes use, the style read from the newest upload, and why the newest upload couldn't be read
-- for its look when it couldn't. At most one row; no row means the standard layout.
CREATE TABLE resume_layout (
  id                INTEGER PRIMARY KEY CHECK (id = 1),
  layout            TEXT NOT NULL CHECK (layout IN ('original', 'standard')),
  style_id          TEXT REFERENCES resume_styles (id),
  unreadable_reason TEXT,
  updated_at        TEXT NOT NULL
) STRICT;

ALTER TABLE resume_versions ADD COLUMN style_id TEXT REFERENCES resume_styles (id);

-- A new story item kind, 'summary': the paragraph some resumes have under the name, which setup used to squeeze
-- into the headline. SQLite can't change a CHECK in place, so the table is rebuilt with the same rows and renamed,
-- which also points foreign keys at the new name. story_interviews points at these rows, so it is rebuilt with them
-- and dropped first: SQLite only settles a deferred foreign key when the row on either side is written or deleted, so
-- a table left pointing at the dropped one would fail the check when the migration commits.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE story_items_new (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('experience', 'project', 'education', 'achievement', 'skill', 'headline', 'summary')),
  parent_id  TEXT REFERENCES story_items_new (id),
  status     TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'rejected')),
  data       TEXT NOT NULL CHECK (json_valid(data)),
  keywords   TEXT NOT NULL CHECK (json_valid(keywords)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  note       TEXT,
  edit_of    TEXT REFERENCES story_items_new (id)
) STRICT;

INSERT INTO story_items_new (id, kind, parent_id, status, data, keywords, created_at, updated_at, note, edit_of)
  SELECT id, kind, parent_id, status, data, keywords, created_at, updated_at, note, edit_of FROM story_items;

CREATE TABLE story_interviews_new (
  item_id    TEXT PRIMARY KEY REFERENCES story_items_new (id),
  answers    TEXT NOT NULL CHECK (json_valid(answers)),
  updated_at TEXT NOT NULL
) STRICT;
INSERT INTO story_interviews_new (item_id, answers, updated_at) SELECT item_id, answers, updated_at FROM story_interviews;

DROP TABLE story_interviews;
DROP TABLE story_items;
ALTER TABLE story_items_new RENAME TO story_items;
ALTER TABLE story_interviews_new RENAME TO story_interviews;
CREATE INDEX story_items_status ON story_items (status, kind);
CREATE INDEX story_items_parent ON story_items (parent_id);
