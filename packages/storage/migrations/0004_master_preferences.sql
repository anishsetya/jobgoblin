-- The person's choices about their master resume: lines pinned so they always stay, lines hidden so no resume
-- uses them, and their own order within an entry. Preferences only choose among confirmed story items, never
-- add text. At most one row. Spec: ARCHITECTURE.md sections 6 and 7. Epic #58 (#55).
CREATE TABLE master_preferences (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  data       TEXT NOT NULL CHECK (json_valid(data)),
  updated_at TEXT NOT NULL
) STRICT;
