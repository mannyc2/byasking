-- Global D1, migration 0002 (0001 is Better Auth's generated schema: users, auth_sessions, auth_accounts, auth_verifications).
-- Times are Unix epoch milliseconds, UTC. Public ids are TypeIDs (prefix + UUIDv7 in base32).

CREATE TABLE learners (
  learner_id   TEXT    PRIMARY KEY,                       -- lrn_…, also the Durable Object name
  user_id      TEXT    NOT NULL UNIQUE REFERENCES users(id),
  jurisdiction TEXT    NOT NULL DEFAULT 'global',          -- 'global' | 'eu'; picks the DO namespace
  status       TEXT    NOT NULL DEFAULT 'active',          -- 'active' | 'deleting'
  created_at   INTEGER NOT NULL,
  delete_after INTEGER,                                    -- end of the 7-day undo window
  CHECK ((status = 'deleting') = (delete_after IS NOT NULL))
) STRICT, WITHOUT ROWID;

CREATE INDEX learners_delete_due ON learners (delete_after) WHERE delete_after IS NOT NULL;

CREATE TABLE learner_alarms (
  learner_id   TEXT    PRIMARY KEY REFERENCES learners(learner_id) ON DELETE CASCADE,
  jurisdiction TEXT    NOT NULL,
  next_at      INTEGER NOT NULL,
  reason       TEXT    NOT NULL,                           -- 'nudge' | 'final'
  updated_at   INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE INDEX learner_alarms_due ON learner_alarms (next_at, learner_id, jurisdiction);

CREATE TABLE tombstones (
  learner_id   TEXT    PRIMARY KEY,
  jurisdiction TEXT    NOT NULL,
  deleted_at   INTEGER NOT NULL,
  purge_after  INTEGER NOT NULL                            -- deleted_at + 90 days
) STRICT, WITHOUT ROWID;

PRAGMA optimize;
