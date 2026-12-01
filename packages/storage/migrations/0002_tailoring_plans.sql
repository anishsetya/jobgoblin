-- The tailoring plan of each application: what a tailor run read in the whole posting before drafting
-- (must-haves, what Your story covers and where, the gaps, the best achievements). One row per
-- application; recording a plan again replaces it. Spec: ARCHITECTURE.md section 8.4 (tailoring plan).
CREATE TABLE tailoring_plans (
  application_id TEXT PRIMARY KEY REFERENCES applications (id),
  plan           TEXT NOT NULL CHECK (json_valid(plan)),
  created_at     TEXT NOT NULL
) STRICT;
