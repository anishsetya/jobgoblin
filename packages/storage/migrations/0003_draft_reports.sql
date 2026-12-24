-- What the server noticed about each accepted resume draft: the fingerprint of Your story it was made from
-- (so Review can say when the story changed since), how full the printed page is, and notes for the person
-- that did not stop the draft. One row per application and resume version; drafting the same version again
-- replaces it. Spec: ARCHITECTURE.md section 8.4. Epic #58 (#51, #56, #57).
CREATE TABLE draft_reports (
  application_id TEXT NOT NULL REFERENCES applications (id),
  version_id     TEXT NOT NULL REFERENCES resume_versions (version_id),
  story_version  TEXT NOT NULL,
  page_fill      REAL CHECK (page_fill IS NULL OR (page_fill >= 0 AND page_fill <= 1)),
  notes          TEXT NOT NULL CHECK (json_valid(notes)),
  created_at     TEXT NOT NULL,
  PRIMARY KEY (application_id, version_id)
) STRICT;
