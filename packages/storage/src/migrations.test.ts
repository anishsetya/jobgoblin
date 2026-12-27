import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  Actor,
  ApplicationResumeState,
  ApplicationStatus,
  Ats,
  Band,
  CompanyStatus,
  HISTORY_EVENT_TYPES,
  JobSource,
  ModelTier,
  ProfileSectionName,
  ProofType,
  Region,
  RunKind,
  RunStatus,
  RunTaskState,
  StoryItemKind,
  StoryItemStatus,
  SubmitMode,
  UploadKind,
} from "@jobgoblin/schemas";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseTooNewError } from "./errors";
import { defaultMigrationsDir, readSchemaVersion } from "./migrations";
import { openDatabase } from "./openDatabase";
import { aHistoryEvent, anApplicationInDatabase, makeTempDir, openTestDatabase, removeTempDirs } from "./testSupport";
import { insertHistoryEvent } from "./tables/historyEvents";

afterEach(removeTempDirs);

function newestMigrationNumber(): number {
  const names = fs.readdirSync(defaultMigrationsDir()).filter((name) => /^\d{4}_.+\.sql$/.test(name));
  return names.length;
}

// A migrations folder made for one test.
function makeMigrationsDir(files: Record<string, string>): string {
  const directory = makeTempDir();
  for (const [name, sql] of Object.entries(files)) {
    fs.writeFileSync(path.join(directory, name), sql);
  }
  return directory;
}

describe("migrations", () => {
  it("creates every table on a new database and records the schema version", () => {
    const db = openTestDatabase();

    const tables = db.sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((row) => row.name);

    expect(readSchemaVersion(db)).toBe(newestMigrationNumber());
    expect(tables).toEqual([
      "answers", "application_resumes", "applications", "approvals", "companies", "draft_reports", "feed_cache", "fits",
      "history_events", "jobs", "master_preferences", "master_resume", "profile", "questions", "resume_layout", "resume_styles", "resume_versions", "run_tasks",
      "runs", "settings", "story_interviews", "story_items", "submissions", "tailoring_plans", "uploads",
    ]);
    db.close();
  });

  it("keeps every run, task and question when 0005 rebuilds those tables to add the story run kind", () => {
    const appDataDir = makeTempDir();
    const allMigrations = fs.readdirSync(defaultMigrationsDir()).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
    const upToFour = Object.fromEntries(
      allMigrations.filter((name) => Number(name.slice(0, 4)) <= 4).map((name) => [name, fs.readFileSync(path.join(defaultMigrationsDir(), name), "utf8")]),
    );
    const before = openDatabase({ appDataDir, migrationsDir: makeMigrationsDir(upToFour), backupBeforeMigrate: () => undefined });
    const application = anApplicationInDatabase(before);
    const at = "2026-11-01T00:00:00.000Z";
    before.sqlite.exec(
      `INSERT INTO runs (id, kind, status, model, input, queued_at) VALUES ('run-1', 'tailor', 'done', 'haiku', '{}', '${at}');
       INSERT INTO runs (id, kind, status, model, input, retry_of, queued_at) VALUES ('run-2', 'tailor', 'queued', 'sonnet', '{}', 'run-1', '${at}');
       INSERT INTO run_tasks (run_id, application_id, state, note) VALUES ('run-1', '${application.id}', 'failed', 'too long');
       INSERT INTO questions (id, run_id, run_kind, application_id, text, asked_at) VALUES ('q-1', 'run-1', 'tailor', '${application.id}', 'Which?', '${at}');`,
    );
    before.close();

    const after = openDatabase({ appDataDir, migrationsDir: defaultMigrationsDir(), backupBeforeMigrate: () => undefined });

    expect(after.sqlite.prepare("SELECT id, retry_of FROM runs ORDER BY id").all()).toEqual([
      { id: "run-1", retry_of: null },
      { id: "run-2", retry_of: "run-1" },
    ]);
    expect(after.sqlite.prepare("SELECT note FROM run_tasks").all()).toEqual([{ note: "too long" }]);
    expect(after.sqlite.prepare("SELECT text FROM questions").all()).toEqual([{ text: "Which?" }]);
    expect(after.sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    after.sqlite.exec(`INSERT INTO runs (id, kind, status, model, input, queued_at) VALUES ('run-3', 'story', 'queued', 'sonnet', '{}', '${at}')`);
    after.close();
  });
  it("keeps every story item and the answers that point at them when 0006 rebuilds story_items for summaries", () => {
    const appDataDir = makeTempDir();
    const allMigrations = fs.readdirSync(defaultMigrationsDir()).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
    const upToFive = Object.fromEntries(
      allMigrations.filter((name) => Number(name.slice(0, 4)) <= 5).map((name) => [name, fs.readFileSync(path.join(defaultMigrationsDir(), name), "utf8")]),
    );
    const before = openDatabase({ appDataDir, migrationsDir: makeMigrationsDir(upToFive), backupBeforeMigrate: () => undefined });
    const at = "2026-11-01T00:00:00.000Z";
    before.sqlite.exec(
      `INSERT INTO story_items (id, kind, parent_id, status, data, keywords, created_at, updated_at) VALUES ('job', 'experience', NULL, 'confirmed', '{"text":"Engineer"}', '[]', '${at}', '${at}');
       INSERT INTO story_items (id, kind, parent_id, status, data, keywords, created_at, updated_at, note) VALUES ('win', 'achievement', 'job', 'pending', '{"text":"Cut costs"}', '[]', '${at}', '${at}', 'thin');
       INSERT INTO story_interviews (item_id, answers, updated_at) VALUES ('job', '{}', '${at}');`,
    );
    before.close();

    const after = openDatabase({ appDataDir, migrationsDir: defaultMigrationsDir(), backupBeforeMigrate: () => undefined });

    expect(after.sqlite.prepare("SELECT id, parent_id, note FROM story_items ORDER BY id").all()).toEqual([
      { id: "job", parent_id: null, note: null },
      { id: "win", parent_id: "job", note: "thin" },
    ]);
    expect(after.sqlite.prepare("SELECT item_id FROM story_interviews").all()).toEqual([{ item_id: "job" }]);
    expect(after.sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    after.sqlite.exec(`INSERT INTO story_items (id, kind, parent_id, status, data, keywords, created_at, updated_at) VALUES ('sum', 'summary', NULL, 'confirmed', '{"text":"Engineer who ships."}', '[]', '${at}', '${at}')`);
    expect(() => after.sqlite.exec("INSERT INTO story_items (id, kind, parent_id, status, data, keywords, created_at, updated_at) VALUES ('bad', 'win', 'missing', 'confirmed', '{}', '[]', 'x', 'x')")).toThrow();
    after.close();
  });

  describe("0007, a summary paragraph saved as the headline", () => {
    const PARAGRAPH =
      "Backend engineer building reliable services for logistics teams. Led the tracking API from design to production and cut " +
      "its latency 40%. Strong in Python, PostgreSQL and the platforms they run on.";

    // The story items after 0007, starting from a database at 0006 that holds the given [id, kind, status, text] rows.
    function kindsAfterUpgrade(rows: [id: string, kind: string, status: string, text: string][]): Record<string, unknown> {
      const appDataDir = makeTempDir();
      const names = fs.readdirSync(defaultMigrationsDir()).filter((name) => /^\d{4}_.+\.sql$/.test(name) && Number(name.slice(0, 4)) <= 6);
      const upToSix = Object.fromEntries(names.map((name) => [name, fs.readFileSync(path.join(defaultMigrationsDir(), name), "utf8")]));
      const before = openDatabase({ appDataDir, migrationsDir: makeMigrationsDir(upToSix), backupBeforeMigrate: () => undefined });
      const insert = before.sqlite.prepare("INSERT INTO story_items (id, kind, status, data, keywords, created_at, updated_at) VALUES (?, ?, ?, ?, '[]', 'x', 'x')");
      for (const [id, kind, status, text] of rows) insert.run(id, kind, status, JSON.stringify({ text }));
      before.close();

      const after = openDatabase({ appDataDir, migrationsDir: defaultMigrationsDir(), backupBeforeMigrate: () => undefined });
      const kinds = Object.fromEntries(after.sqlite.prepare("SELECT id, kind FROM story_items").all().map((row) => [String(row.id), row.kind]));
      after.close();
      return kinds;
    }

    it("becomes the summary, while a real headline stays", () => {
      expect(kindsAfterUpgrade([["long", "headline", "confirmed", PARAGRAPH]])).toEqual({ long: "summary" });
      expect(kindsAfterUpgrade([["short", "headline", "confirmed", "Backend Engineer · APIs and data"]])).toEqual({ short: "headline" });
    });

    it("leaves a long headline that is one line of phrases, as LinkedIn has them", () => {
      const phrases = Array.from({ length: 12 }, (_, index) => `Speciality ${index}`).join(" | ");
      expect(phrases.length).toBeGreaterThan(160);
      expect(kindsAfterUpgrade([["phrases", "headline", "confirmed", phrases]])).toEqual({ phrases: "headline" });
    });

    it("leaves everything as it is for someone who already has a summary", () => {
      const rows: [string, string, string, string][] = [["long", "headline", "confirmed", PARAGRAPH], ["sum", "summary", "confirmed", "Engineer who ships."]];
      expect(kindsAfterUpgrade(rows)).toEqual({ long: "headline", sum: "summary" });
    });
  });

  it("does not ask for a backup when the database is brand new", () => {
    const backupBeforeMigrate = vi.fn();

    const db = openDatabase({
      appDataDir: makeTempDir(),
      migrationsDir: defaultMigrationsDir(),
      backupBeforeMigrate,
    });

    expect(backupBeforeMigrate).not.toHaveBeenCalled();
    db.close();
  });

  it("asks for a backup before upgrading a database that already holds data, then upgrades it", () => {
    const appDataDir = makeTempDir();
    const firstMigration = "CREATE TABLE notes (id INTEGER PRIMARY KEY) STRICT;";
    const migrationsV1 = makeMigrationsDir({ "0001_start.sql": firstMigration });
    openDatabase({ appDataDir, migrationsDir: migrationsV1, backupBeforeMigrate: () => undefined }).close();
    const migrationsV2 = makeMigrationsDir({
      "0001_start.sql": firstMigration,
      "0002_more.sql": "CREATE TABLE tags (id INTEGER PRIMARY KEY) STRICT;",
    });
    const versionSeenByBackup: number[] = [];

    const db = openDatabase({
      appDataDir,
      migrationsDir: migrationsV2,
      backupBeforeMigrate: (database) => versionSeenByBackup.push(readSchemaVersion(database)),
    });

    expect(versionSeenByBackup).toEqual([1]);
    expect(readSchemaVersion(db)).toBe(2);
    db.close();
  });

  it("refuses a database written by a newer Jobgoblin, with the plain message, and lets go of the file", () => {
    const appDataDir = makeTempDir();
    openTestDatabase(appDataDir).close();
    const newer = new DatabaseSync(path.join(appDataDir, "jobgoblin.db"));
    newer.exec("PRAGMA user_version = 99");
    newer.close();

    const open = () =>
      openDatabase({ appDataDir, migrationsDir: defaultMigrationsDir(), backupBeforeMigrate: () => undefined });

    expect(open).toThrow(DatabaseTooNewError);
    expect(open).toThrow("Update Jobgoblin to open your data.");
    expect(() => fs.rmSync(path.join(appDataDir, "jobgoblin.db"))).not.toThrow();
  });

  it("leaves the database as it was when a migration fails halfway", () => {
    const appDataDir = makeTempDir();
    const goodStart = "CREATE TABLE notes (id INTEGER PRIMARY KEY) STRICT;";
    const startOnly = makeMigrationsDir({ "0001_start.sql": goodStart });
    openDatabase({ appDataDir, migrationsDir: startOnly, backupBeforeMigrate: () => undefined }).close();
    const brokenSecond = makeMigrationsDir({
      "0001_start.sql": goodStart,
      "0002_broken.sql": "CREATE TABLE half_done (id INTEGER); THIS IS NOT SQL;",
    });

    const upgrade = () =>
      openDatabase({ appDataDir, migrationsDir: brokenSecond, backupBeforeMigrate: () => undefined });
    expect(upgrade).toThrow();

    const db = openDatabase({ appDataDir, migrationsDir: startOnly, backupBeforeMigrate: () => undefined });
    const halfDoneTable = db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name = 'half_done'").get();
    expect(readSchemaVersion(db)).toBe(1);
    expect(halfDoneTable).toBeUndefined();
    db.close();
  });

  it("refuses migration files with a gap in their numbering", () => {
    const migrationsDir = makeMigrationsDir({
      "0001_start.sql": "CREATE TABLE a (id INTEGER) STRICT;",
      "0003_skipped_two.sql": "CREATE TABLE b (id INTEGER) STRICT;",
    });

    const open = () =>
      openDatabase({ appDataDir: makeTempDir(), migrationsDir, backupBeforeMigrate: () => undefined });

    expect(open).toThrow(/without gaps/);
  });
});

// The schema as it is after every migration, read back from the database itself: a later migration may rebuild
// a table (0005 added the "story" run kind), so the first file alone is not the truth.
describe("CHECK lists in the migrated schema", () => {
  function checkListFor(table: string, column: string): string[] {
    const db = openTestDatabase();
    const row = db.sqlite.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
    db.close();
    expect(row, `table ${table} is in the schema`).toBeDefined();
    const tableSql = String(row?.sql ?? "");
    const list = new RegExp(`CHECK \\(\\s*${column} IN \\(((?:\\s*'[^']*'\\s*,?)+)\\s*\\)\\s*\\)`).exec(tableSql);
    expect(list, `${table}.${column} has a CHECK list`).not.toBeNull();
    return [...(list?.[1] ?? "").matchAll(/'([^']*)'/g)].map((match) => match[1] ?? "");
  }

  const checkedColumns: [table: string, column: string, allowed: readonly string[]][] = [
    ["applications", "status", ApplicationStatus.options],
    ["runs", "status", RunStatus.options],
    ["profile", "section", ProfileSectionName.options],
    ["story_items", "kind", StoryItemKind.options],
    ["story_items", "status", StoryItemStatus.options],
    ["uploads", "kind", UploadKind.options],
    ["companies", "ats", Ats.options],
    ["companies", "status", CompanyStatus.options],
    ["jobs", "source", JobSource.options],
    ["jobs", "region", Region.options],
    ["applications", "band", Band.options],
    ["applications", "submit_mode", SubmitMode.options],
    ["fits", "band", Band.options],
    ["application_resumes", "state", ApplicationResumeState.options],
    ["approvals", "submit_mode", SubmitMode.options],
    ["submissions", "proof_type", ProofType.options],
    ["runs", "kind", RunKind.options],
    ["runs", "model", ModelTier.options],
    ["run_tasks", "state", RunTaskState.options],
    ["questions", "run_kind", RunKind.options],
    ["history_events", "actor", Actor.options],
    ["history_events", "type", HISTORY_EVENT_TYPES],
  ];

  it.each(checkedColumns)("lists exactly the values of its enum for %s.%s", (table, column, allowed) => {
    const listedInSql = checkListFor(table, column);

    expect([...listedInSql].sort()).toEqual([...allowed].sort());
  });

  it("lists all 20 application statuses and all 8 run statuses", () => {
    expect(checkListFor("applications", "status")).toHaveLength(20);
    expect(checkListFor("runs", "status")).toHaveLength(8);
  });
});

describe("history_events", () => {
  it("refuses to change a row", () => {
    const db = openTestDatabase();
    anApplicationInDatabase(db);
    insertHistoryEvent(db, aHistoryEvent());

    const change = () => db.sqlite.prepare("UPDATE history_events SET detail = 'rewritten'").run();

    expect(change).toThrow(/append-only/);
    db.close();
  });

  it("refuses to delete a row", () => {
    const db = openTestDatabase();
    anApplicationInDatabase(db);
    insertHistoryEvent(db, aHistoryEvent());

    const remove = () => db.sqlite.prepare("DELETE FROM history_events").run();

    expect(remove).toThrow(/append-only/);
    db.close();
  });
});
