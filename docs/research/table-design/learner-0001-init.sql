-- Learner Durable Object, migration 0001. One SQLite database per learner.
-- Times are Unix epoch milliseconds, UTC. Public ids are TypeIDs; internal ids are INTEGER rowids.

CREATE TABLE learner (
  id                  INTEGER PRIMARY KEY CHECK (id = 1),  -- exactly one row
  learner_id          TEXT    NOT NULL,
  created_at          INTEGER NOT NULL,
  time_zone           TEXT    NOT NULL,                    -- IANA name
  projection_version  INTEGER NOT NULL,
  nudges_enabled      INTEGER NOT NULL DEFAULT 0 CHECK (nudges_enabled IN (0, 1)),
  keep_full_answers   INTEGER NOT NULL DEFAULT 0 CHECK (keep_full_answers IN (0, 1)),
  retention_target    REAL    NOT NULL DEFAULT 0.9 CHECK (retention_target BETWEEN 0.7 AND 0.97),
  last_export_at      INTEGER,
  topic_count         INTEGER NOT NULL DEFAULT 0,          -- counters, so quotas never need COUNT(*)
  skill_count         INTEGER NOT NULL DEFAULT 0,
  event_count         INTEGER NOT NULL DEFAULT 0,
  payload_bytes       INTEGER NOT NULL DEFAULT 0,
  writes_day          TEXT,                                -- UTC day of writes_today
  writes_today        INTEGER NOT NULL DEFAULT 0,          -- daily write cap; per-minute limits live in memory
  next_alarm_at       INTEGER,
  next_alarm_reason   TEXT,
  indexed_alarm_at    INTEGER                              -- last value sent to D1 learner_alarms
) STRICT;

CREATE TABLE payloads (
  payload_id   INTEGER PRIMARY KEY,
  kind         TEXT    NOT NULL,                           -- question | answer_summary | full_answer | misconception | session_summary
  key_version  INTEGER NOT NULL,
  ciphertext   BLOB,                                       -- AES-256-GCM under the learner's data key; NULL once forgotten
  byte_length  INTEGER NOT NULL,
  created_at   INTEGER NOT NULL,
  forgotten_at INTEGER,
  CHECK ((ciphertext IS NULL) = (forgotten_at IS NOT NULL))
) STRICT;

CREATE TABLE events (
  seq              INTEGER PRIMARY KEY,                    -- per-learner order; no AUTOINCREMENT, rows are never deleted
  event_id         TEXT    NOT NULL UNIQUE,                -- client-supplied UUIDv7 or a derived key
  type             TEXT    NOT NULL,
  schema_version   INTEGER NOT NULL,
  topic_id         TEXT,
  skill_id         TEXT,
  occurred_at      INTEGER NOT NULL,                       -- agent clock
  recorded_at      INTEGER NOT NULL,                       -- server clock
  local_day        TEXT,                                   -- YYYY-MM-DD in the check's time zone
  actor_kind       TEXT    NOT NULL,                       -- claude_code | claude_ai | chatgpt | cursor | web | hosted_agent | system
  actor_client     TEXT,                                   -- OAuth client id, or 'pat'
  actor_credential TEXT,                                   -- tok_… or the OAuth grant id, never a secret
  payload_id       INTEGER REFERENCES payloads(payload_id),
  data             TEXT    NOT NULL CHECK (json_valid(data))
) STRICT;

CREATE INDEX events_by_skill ON events (skill_id, seq) WHERE skill_id IS NOT NULL;

CREATE TABLE topics (
  topic_id    TEXT    PRIMARY KEY,                         -- tp_…
  name        TEXT    NOT NULL,
  goal        TEXT,
  version     INTEGER NOT NULL DEFAULT 1,
  created_seq INTEGER NOT NULL,
  updated_seq INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  archived_at INTEGER
) STRICT;

CREATE TABLE skills (
  skill_id         TEXT    PRIMARY KEY,                    -- sk_…, kept across renames
  topic_id         TEXT    NOT NULL REFERENCES topics(topic_id),
  name             TEXT    NOT NULL,
  description      TEXT,
  position         INTEGER NOT NULL,
  prerequisite_ids TEXT    NOT NULL DEFAULT '[]' CHECK (json_valid(prerequisite_ids)),
  version          INTEGER NOT NULL DEFAULT 1,
  created_seq      INTEGER NOT NULL,
  updated_seq      INTEGER NOT NULL,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  archived_at      INTEGER
) STRICT;

CREATE TABLE skill_state (
  skill_id           TEXT    PRIMARY KEY REFERENCES skills(skill_id),
  topic_id           TEXT    NOT NULL,
  level              INTEGER NOT NULL DEFAULT 0 CHECK (level BETWEEN 0 AND 5),
  scheduler          TEXT    NOT NULL,                     -- 'ladder' | 'fsrs6'
  card               TEXT    NOT NULL CHECK (json_valid(card)),  -- scheduler state, owned by ReviewScheduler
  due_at             INTEGER,
  final_due_at       INTEGER,                              -- delayed final, 7 days after level 5
  last_rated_day     TEXT,                                 -- one rating per skill per local day
  last_evidence_at   INTEGER,
  last_actor_kind    TEXT,
  p_next_level       REAL,                                 -- BKT, advisory only
  last_seq           INTEGER NOT NULL,
  projection_version INTEGER NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1            -- bumps on every change; live socket and If-Match
) STRICT;

CREATE TABLE misconceptions (
  misconception_id TEXT    PRIMARY KEY,                    -- mc_…
  topic_id         TEXT    NOT NULL REFERENCES topics(topic_id),
  skill_id         TEXT    REFERENCES skills(skill_id),
  code             TEXT    NOT NULL,
  payload_id       INTEGER REFERENCES payloads(payload_id),
  status           TEXT    NOT NULL,                       -- open | resolved
  opened_seq       INTEGER NOT NULL,
  resolved_seq     INTEGER,
  created_at       INTEGER NOT NULL,
  resolved_at      INTEGER
) STRICT;

CREATE TABLE sessions (
  session_id         TEXT    PRIMARY KEY,                  -- ss_…
  topic_id           TEXT    NOT NULL REFERENCES topics(topic_id),
  actor_kind         TEXT    NOT NULL,
  actor_credential   TEXT,
  started_at         INTEGER NOT NULL,
  lease_expires_at   INTEGER NOT NULL,
  ended_at           INTEGER,
  summary_payload_id INTEGER REFERENCES payloads(payload_id),
  started_seq        INTEGER NOT NULL,
  ended_seq          INTEGER
) STRICT;

CREATE TABLE idempotency (
  key        TEXT    PRIMARY KEY,                          -- 'd:' + sha256(credential, tool, canonical args), or a client key on tools without an event_id
  tool       TEXT    NOT NULL,
  args_hash  BLOB    NOT NULL CHECK (length(args_hash) = 32),
  result     TEXT    NOT NULL CHECK (json_valid(result)),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;

CREATE TABLE credentials (
  token_hash   BLOB    PRIMARY KEY CHECK (length(token_hash) = 32),  -- SHA-256 of the whole stp_ token
  credential_id TEXT   NOT NULL UNIQUE,                    -- tok_…, shown in the app and written as the actor
  name         TEXT    NOT NULL,
  scopes       TEXT    NOT NULL,                           -- space-separated, as in OAuth
  last4        TEXT    NOT NULL CHECK (length(last4) = 4),
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,
  last_used_at INTEGER,                                    -- written at most once an hour
  revoked_at   INTEGER
) STRICT, WITHOUT ROWID;

CREATE TABLE revoked_credentials (
  credential_id TEXT    PRIMARY KEY,                       -- an OAuth grant id
  revoked_at    INTEGER NOT NULL,
  forget_after  INTEGER NOT NULL                           -- revoked_at + 1 day, past KV's propagation
) STRICT, WITHOUT ROWID;

CREATE TABLE outbox (
  outbox_id       INTEGER PRIMARY KEY,
  kind            TEXT    NOT NULL,                        -- notify | alarm_index
  body            TEXT    NOT NULL CHECK (json_valid(body)),
  created_at      INTEGER NOT NULL,
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL
) STRICT;

CREATE TABLE chat_threads (
  topic_id    TEXT    PRIMARY KEY REFERENCES topics(topic_id),
  key_version INTEGER NOT NULL,
  history     BLOB    NOT NULL,                            -- encrypted Chat.exportJson, capped at 1 MB
  turn_count  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
) STRICT;

CREATE TABLE learner_secrets (
  name        TEXT    PRIMARY KEY,                         -- 'anthropic_api_key'
  key_version INTEGER NOT NULL,
  ciphertext  BLOB    NOT NULL,
  last4       TEXT    NOT NULL,
  updated_at  INTEGER NOT NULL
) STRICT;

CREATE TABLE audit (
  audit_id         INTEGER PRIMARY KEY,
  at               INTEGER NOT NULL,
  action           TEXT    NOT NULL,                       -- sign_in | token_created | token_revoked | grant_revoked | export_requested | secret_set | secret_cleared | settings_changed | payload_forgotten | deletion_requested | deletion_cancelled
  ip_prefix        TEXT,                                   -- /24 or /48 only, for sign-ins
  actor_kind       TEXT    NOT NULL,
  actor_client     TEXT,
  actor_credential TEXT,
  detail           TEXT    CHECK (detail IS NULL OR json_valid(detail))
) STRICT;
