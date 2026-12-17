import type { SyncSql } from "./sql.ts"

// Hand-written SQL, applied lazily on the object's first wake after a deploy. Append only: never edit a shipped step.
export const MIGRATIONS: ReadonlyArray<string> = [
  `
  CREATE TABLE events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL,
    part INTEGER NOT NULL DEFAULT 0,
    schema_version INTEGER NOT NULL,
    occurred_at INTEGER NOT NULL,
    recorded_at INTEGER NOT NULL,
    actor TEXT NOT NULL,
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    UNIQUE (event_id, part)
  );
  CREATE TABLE payloads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    field TEXT NOT NULL,
    text TEXT NOT NULL,
    flagged INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE enrolments (
    course_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    version INTEGER NOT NULL,
    enrolled_at INTEGER NOT NULL
  );
  CREATE TABLE skill_state (
    course_id TEXT NOT NULL,
    skill_id TEXT NOT NULL,
    name TEXT NOT NULL,
    prerequisites TEXT NOT NULL,
    level INTEGER NOT NULL,
    card TEXT NOT NULL,
    due_at INTEGER,
    last_evidence_at INTEGER,
    version INTEGER NOT NULL,
    projection_version INTEGER NOT NULL,
    PRIMARY KEY (course_id, skill_id)
  );
  CREATE INDEX skill_state_due ON skill_state (due_at);
  CREATE TABLE sessions (
    session_id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL,
    token_id TEXT NOT NULL,
    agent TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    ended_at INTEGER
  );
  CREATE TABLE idempotency (
    key TEXT PRIMARY KEY,
    tool TEXT NOT NULL,
    args_hash TEXT NOT NULL,
    result TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX idempotency_created ON idempotency (created_at);
  CREATE TABLE rate_buckets (
    key TEXT PRIMARY KEY,
    tat INTEGER NOT NULL
  );
  CREATE TABLE outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  // M2: the session page. A beat body is stored once by its id; beats_shown lists what each session showed.
  `
  CREATE TABLE beats (
    beat_id TEXT PRIMARY KEY,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE beats_shown (
    seq INTEGER NOT NULL,
    beat_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    skill_id TEXT NOT NULL,
    shown_at INTEGER NOT NULL,
    PRIMARY KEY (session_id, seq)
  );
  CREATE INDEX beats_shown_course ON beats_shown (course_id, shown_at);
  `
]

export const migrate = (sql: SyncSql): number => {
  sql.script("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
  const row = sql.all("SELECT value FROM meta WHERE key = 'schema_version'")[0]
  const current = row === undefined ? 0 : Number(row.value)
  for (let v = current; v < MIGRATIONS.length; v++) {
    sql.transaction(() => {
      sql.script(MIGRATIONS[v]!)
      sql.run(
        "INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        String(v + 1)
      )
    })
  }
  return MIGRATIONS.length
}
