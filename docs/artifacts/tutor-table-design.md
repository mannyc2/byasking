# Tutor table design

Written Dec 1, 2026. Status note added Dec 19, 2026

> **Status: partly superseded.** v3 is built, and the tables it uses are in [`packages/learner-store/src/db/schema.ts`](../../code/packages/learner-store/src/db/schema.ts) and [`packages/auth/src/db/schema.ts`](../../code/packages/auth/src/db/schema.ts). [v3 architecture](v3-architecture.md#data) describes them, and wins where this page differs.
>
> **What changed:**
>
> - Topics became **courses**: `enrolments`, and `skill_state` keyed by course and skill. There are no `topics` or `skills` tables.
> - The schema is **Drizzle**, and `drizzle-kit` writes the SQL. The DDL below isn't run.
> - OAuth grants live in the **`OAuthStore` Durable Object**, not in KV, so nothing copies revoked grants and there is no `revoked_credentials`. The stack has no KV at all.
> - Personal tokens carry a **keyed HMAC** instead of a CRC32, and `g` or `e` for the jurisdiction. Still true: the object's `credentials` table decides, and D1 is never read for an agent's call.
> - **No free text from a session is stored**, so there is no `payloads`, `misconceptions` or `chat_threads` table and no encryption key in KV. Misconceptions are codes on `CheckRecorded` and in `skill_state`.
> - Exact rate limits are rows (`rate_buckets`), not memory. `skill_state` has an index on its due date.
> - New tables: `diagrams`, `jobs`, `transcript_turns`, and one `outbox` for reminders and analytics facts.
> - No daily cron yet. Each object arms its own alarm, and `learner_alarms` in D1 is ready for a sweep.
>
> **Still useful:** why learning data sits in one object per learner and D1 is only a directory, the cost of a written row, the append-only log with rebuildable projections, the deletion order with tombstones, the scaling limits, and the conventions for the course, corpus and beat tables, which M3 still has to design.

## Key decisions

Each learner's object holds all of their learning and their personal tokens in 15 tables; one global D1 holds 3 small tables of account plumbing beside Better Auth's, with no learning content; OAuth lives in Workers KV because the OAuth library only stores there. An MCP call reads nothing from D1, and a `record_check` writes 5 rows, or 6 when it carries text.

1. **Learning data stays in the learner's Durable Object.** An append-only `events` table is the source of truth; `topics`, `skills`, `skill_state`, `misconceptions` and `sessions` are projections updated in the same synchronous transaction and rebuildable from `events`.
2. **Personal tokens live in the learner's object too.** A token carries the learner id and jurisdiction in clear before its secret, so the Worker routes it straight to the object, which checks the hash against its own `credentials`. Revoking is one write in one place and takes effect on the next call.
3. **D1 is a directory, not a database of learners.** It maps a signed-in user to a learner id and jurisdiction, keeps an index of pending alarms for the daily sweep, and deletion tombstones.
4. **OAuth grants and tokens live in KV, managed by `workers-oauth-provider`.** It has no D1 or custom store. We set its `userId` to our learner id, so an OAuth token also reaches the object without D1. A revoked grant id is copied into the object's `revoked_credentials` for a day, which covers KV catching up.
5. **Writes cost 1,000 times what reads cost**, on both D1 and object SQLite ($1.00 vs $0.001 per million rows, and every index entry is another written row). So the learner's object has one secondary index, on `events`, and scans its small tables; per-minute rate limits live in memory, not in rows.
6. **Conventions:** STRICT tables, Unix-millisecond `INTEGER` times, TypeID public ids (a prefix plus a UUIDv7), `INTEGER` rowids for internal ids, enums checked by Effect Schema rather than `CHECK`, so adding a value never means rebuilding a table in every object.
7. **Migrations are plain SQL files.** D1 files run at deploy through Alchemy; object files run lazily on wake in a `_migrations` ledger, because `PRAGMA user_version` doesn't work in Durable Objects. Every migration is additive; rule changes are re-projections, not migrations.
8. **Free text is encrypted at rest** with the learner's data key. The wrapped key lives in KV, which has no point-in-time restore, so deleting it makes the 30-day PITR and Time Travel copies unreadable at once.
9. **One D1 is enough** for several million learners, because it holds about 1 to 2 KB per learner and sees writes only at sign-in, alarm changes and deletion. When it isn't enough, split by routing key rather than by region.

The DDL in this doc runs as written on SQLite 3.45; the files are in `docs/research/table-design/`.

## Where data lives

A row goes in the learner's object if it is about that learner's learning or is only ever read with one learner in hand; it goes in D1 only if something must find it without knowing the learner first.

*Diagram: An agent call never reads D1 (where data lives · 4 stores, 1 Worker)*

Agent calls reach only the learner's object, plus KV when the token is an OAuth one. D1 serves the web app and the daily cron.

That test gives four places:

| Store | Holds | Found by | Why there |
| --- | --- | --- | --- |
| Learner Durable Object (SQLite, one per learner) | Events, payloads, topics, skills, skill state, misconceptions, sessions, personal tokens, revoked grant ids, idempotency, outbox, hosted-agent chat, BYO key, audit | `idFromName(learner_id)` in the learner's jurisdiction; both travel inside every token | One writer, structural isolation, EU placement, 30-day PITR, delete with `deleteAll()` |
| D1, one global database | `users` and Better Auth's sessions, accounts and verifications; `learners`, `learner_alarms`, `tombstones` | Email, session cookie, due time | Must be found before the learner is known, or across learners |
| Workers KV (`OAUTH_KV`) | OAuth clients, grants, hashed access and refresh tokens, consent transactions; in a second namespace, `KEYS_KV`, each learner's wrapped data key | The OAuth library's own keys | `workers-oauth-provider` 1.x stores only in KV; KV has no point-in-time restore, so a deleted key stays deleted |
| R2 | Export zips, encrypted, deleted after 7 days | A signed link | Large one-off files |

**Not in D1, on purpose:** skill names, levels, due dates, check counts, anything an agent wrote. The due-review queue stays in each object; D1 keeps only one row per learner with a pending alarm, holding the time and nothing about why beyond `nudge` or `final`.

**Request paths:**

- A personal token: the Worker checks the CRC, reads the learner id and jurisdiction from the token, and calls the object, which finds the hash in its `credentials` (held in memory after wake). No D1.
- An OAuth token: the provider checks KV; the token carries the learner id as its `userId`. The object then checks `revoked_credentials`. No D1.
- The web app: Better Auth's session lookup in D1 and `learners` by `user_id` (one replica read each, through the Sessions API), then the object.
- The daily sweep: one indexed range read on `learner_alarms`, then a call to each object it lists.

## Conventions

Every table we own is STRICT, snake\_case and plural, times are UTC milliseconds, and the database checks shapes while Effect Schema checks meanings.

| Topic | Rule | Why |
| --- | --- | --- |
| Table type | `STRICT` on every table we own | SQLite otherwise stores any type in any column; STRICT refuses a string in an `INTEGER` column (SQLite 3.37+) |
| Better Auth's tables | Generated by its CLI, renamed to `users`, `auth_sessions`, `auth_accounts`, `auth_verifications`, otherwise left as it emits them | It validates its own schema on first use; we don't fight its types |
| Public ids | TypeID: a prefix and a UUIDv7 in base32, such as `sk_01jd…`. Prefixes: `lrn_`, `usr_`, `tok_`, `tp_`, `sk_`, `mc_`, `ss_` | UUIDv7 is the RFC 9562 standard and sorts by time; the prefix makes an id self-describing in logs and errors |
| Event ids | The client's UUIDv7 when it sends one, otherwise a derived key | It doubles as the idempotency key |
| Internal ids | `INTEGER PRIMARY KEY` (the rowid) for `seq`, `payload_id`, `outbox_id`, `audit_id` | Never leaves the object, so it can be the cheapest key |
| `WITHOUT ROWID` | Only for small rows keyed by text: in D1 all four of our tables; in the object `credentials` and `revoked_credentials` | SQLite's guidance: it helps for non-integer keys when rows are under about 1/20 of a page (200 bytes at 4 KB) |
| Times | `INTEGER` Unix milliseconds, UTC, named `*_at` | Compact, sorts and compares as numbers, within JavaScript's 52-bit precision |
| Local days | `TEXT` `YYYY-MM-DD`, computed at write from the check's time zone | The one-rating-per-day rule needs the learner's day, not UTC's |
| Booleans | `INTEGER` with `CHECK (x IN (0, 1))` | SQLite has no boolean type |
| Enums | `TEXT`, checked by Effect Schema, no `CHECK ... IN` | SQLite can't alter a `CHECK`; a new value would mean rebuilding the table in every learner's object |
| Ranges that never change | `CHECK`, such as `level BETWEEN 0 AND 5` | Cheap and permanent |
| JSON | `TEXT` with `CHECK (json_valid(...))`, only for data we never filter on: event bodies, scheduler state, prerequisite lists, stored results | Readable in exports; columns for anything queried |
| Secrets | Only hashes (`credentials.token_hash`) or ciphertext (`payloads`, `chat_threads`, `learner_secrets`) | A leaked database gives no usable token or text |
| Deletes | Learning history is never deleted row by row: corrections are `CheckVoided` events, retired skills get `archived_at`. Forgetting text clears `payloads.ciphertext`. Operational rows (idempotency, outbox, expired sessions) are hard-deleted. A whole learner is `deleteAll()` | Event sourcing keeps history honest; soft delete only where ids are still referenced |
| Foreign keys | Declared everywhere; D1 enforces them by default | A safety net for the deletion Workflow; dropped only if D1 is ever sharded |

D1's `PRAGMA table_list` reports a `strict` and a `wr` flag, but neither D1's nor Durable Objects' docs say outright that `STRICT` and `WITHOUT ROWID` are accepted. The M0 spike runs both schemas once against each to confirm; if either is refused, the fallback is to drop the keyword and keep the `CHECK`s.

## D1 schema

One database, two migrations: 0001 is Better Auth's generated schema and 0002 is ours, three tables and two indexes. Nothing in it is read on an MCP call.

**Better Auth (migration 0001).** Generated with its CLI (`generate` emits SQL for the Kysely adapter, which supports D1) and committed unchanged apart from names set through `modelName` and `fields`. Ids come from our `generateId` as `usr_` TypeIDs.

| Table | Columns that matter here |
| --- | --- |
| `users` | `id`, `email` (unique), `email_verified`, `name`, `created_at`, `updated_at` |
| `auth_sessions` | `id`, `user_id`, `token` (unique), `expires_at`, `ip_address`, `user_agent` |
| `auth_accounts` | `id`, `user_id`, `provider_id`, `account_id` (magic links only need the credential row) |
| `auth_verifications` | `id`, `identifier`, `value`, `expires_at` (magic-link tokens) |

**Ours (migration 0002):**

```sql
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
```

Notes on choices:

- `learners` is separate from `users` so the Durable Object name never depends on the auth library, and deletion has one row to flip to `deleting`. The web app reads it once per session, not per request.
- `learner_alarms` holds a row only while a learner has a nudge or delayed final pending. The object updates it through its outbox, and only when the time moves by more than 15 minutes, so most checks write nothing to D1.
- `tombstones` holds no email or name. It stops a deleted learner's object being recreated, and lists erasures to re-apply after any restore inside the 30-day Time Travel and PITR windows.
- **Wrapped data keys are not in D1.** They live in a second KV namespace, `KEYS_KV`, as `dek:<learner_id>`. D1 Time Travel keeps 30 days of history, so a key deleted from D1 could be restored, and with it every PITR copy of that learner's text. KV offers no point-in-time restore, so deleting the key there shreds the ciphertext in every copy. The object reads its key once per wake and keeps it in memory.
- **Security events moved to the learner's `audit`** (sign-ins, token changes, deletion requests), so they are exported and deleted with the learner, and D1 gains no table that grows with activity.

## Learner Durable Object schema

Fifteen tables in three groups: the event log and its payloads, the projections rebuilt from it, and operational tables that never feed a projection.

| Group | Tables | Rebuildable from `events`? |
| --- | --- | --- |
| Source of truth | `events`, `payloads` | They are the source |
| Projections | `topics`, `skills`, `skill_state`, `misconceptions`, `sessions` | Yes, by replay; each row records the `seq` it reflects |
| Operational | `learner`, `credentials`, `revoked_credentials`, `idempotency`, `outbox`, `chat_threads`, `learner_secrets`, `audit` | No, and they don't need to be |

The migration runner adds a sixteenth, `_migrations`, as its ledger.

```sql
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
  token_hash    BLOB    PRIMARY KEY CHECK (length(token_hash) = 32),  -- SHA-256 of the whole stp_ token
  credential_id TEXT    NOT NULL UNIQUE,                   -- tok_…, shown in the app and written as the actor
  name          TEXT    NOT NULL,
  scopes        TEXT    NOT NULL,                          -- space-separated, as in OAuth
  last4         TEXT    NOT NULL CHECK (length(last4) = 4),
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  last_used_at  INTEGER,                                   -- written at most once an hour
  revoked_at    INTEGER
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
```

Notes on choices:

- **`events.seq` is a plain rowid, not `AUTOINCREMENT`.** SQLite picks the largest rowid plus one, which stays monotonic because event rows are never deleted. `AUTOINCREMENT` would add a write to `sqlite_sequence` on every insert.
- **`event_id` is the idempotency key for checks.** A retried `record_check` finds its event through the unique index, compares the argument hash stored in `data`, and returns the skill's current state. Only tools without an event id use the `idempotency` table, which keeps `record_check` to 6 rows written.
- **Projections carry `last_seq` and `projection_version`.** A changed rule or scheduler bumps the version, and stale rows are rebuilt from `events_by_skill`.
- **`skill_state.card` is opaque JSON owned by `ReviewScheduler`**, so moving from the ladder to FSRS-6, or later FSRS-7, changes no column.
- **Text lives only in `payloads`**, encrypted and referenced by id, so forgetting it never rewrites an event. Skill and topic names stay plain so they can be shown and sorted; they are capped and normalized on write.
- **`credentials` is read into memory on wake**, so a personal-token call costs no SQL read. `last_used_at` is written at most hourly.
- **Per-minute rate limits are GCRA state in memory.** An object that sleeps has had no traffic, so losing the state on eviction only forgives an idle learner. The daily cap is two columns on `learner`, already written on every check.
- **`audit` holds what isn't an event**: sign-ins, token and grant changes, exports, secret changes, settings, forgetting, deletion requests. Learning writes are audited by `events` themselves.

## Indexes and the queries they serve

The rule for adding an index: it costs one written row on every insert, and on every update that touches its columns, and a written row costs as much as about 1,000 rows read. So an index earns its place only when the queries it serves would otherwise scan more than about 1,000 rows for each write it adds. Inside a learner's object almost every table is small, so scans win.

### D1

| Query | Runs | Served by |
| --- | --- | --- |
| Web sign-in: find the learner for a user | Once per web session | `learners.user_id` UNIQUE (its automatic index) |
| Web app and deletion: load a learner | Per web request that needs it | `learners` primary key |
| Daily sweep: `SELECT learner_id, jurisdiction FROM learner_alarms WHERE next_at < ? ORDER BY next_at LIMIT 200` | Once a day, paged | `learner_alarms_due`, a covering index (checked with EXPLAIN QUERY PLAN) |
| Deletion cron: `SELECT learner_id, jurisdiction FROM learners WHERE delete_after < ? LIMIT 100` | Once a day | `learners_delete_due`, partial, so active learners add no index entry |
| Tombstone purge: `DELETE FROM tombstones WHERE purge_after < ?` | Once a day | A scan; the table holds 90 days of deletions |
| Better Auth's own lookups | Per web request | The indexes its CLI generates; we don't add any |

### Learner Durable Object

| Query | Runs | Served by |
| --- | --- | --- |
| `record_check` retry: `SELECT data FROM events WHERE event_id = ?` | Every check | `events.event_id` UNIQUE, which doubles as the idempotency key |
| Load and update one skill's state | Every check | `skill_state` primary key |
| Skill history and lazy re-projection: `SELECT … FROM events WHERE skill_id = ? AND seq > ? ORDER BY seq` | On demand | `events_by_skill`, the only secondary index |
| Export and full replay: `SELECT … FROM events WHERE seq > ? ORDER BY seq LIMIT 500` | Rare | `events` primary key |
| What's due: `SELECT … FROM skill_state WHERE due_at <= ? ORDER BY due_at LIMIT 20` | Session start, `next_review` | A scan of at most the learner's skill count |
| Skills in a topic, open misconceptions, open session | Per tool call | Scans of small tables |
| Personal token check | Every token call | `credentials` primary key, held in memory after wake |
| Revoke a token from the app | Rare | `credentials.credential_id` UNIQUE |
| Recent audit entries: `ORDER BY audit_id DESC LIMIT 50` | Settings page | `audit` primary key |

Why `skill_state` has no due index: a learner with a few hundred skills scans a few hundred rows, which costs less than one written row, and the query runs a few times per session. An index on `due_at` would add a written row to almost every check, because almost every check moves `due_at`. At the 20,000-skill quota the scan costs about 20 written rows, so a very large learner would be cheaper with the index. Start without it, watch skill counts, and once the typical learner passes about 1,000 skills add `CREATE INDEX skill_state_due ON skill_state (due_at) WHERE due_at IS NOT NULL` in a migration.

Rows written per `record_check`, from the DDL above: the event row, its `event_id` index entry, its `events_by_skill` entry, the `skill_state` update and the `learner` counters update, which is 5, plus 1 when the check carries text for `payloads`. That beats the cost thread's target of about 7. A check that also opens a misconception or moves the next alarm adds one row each.

## Migrations

Both stores use plain, numbered SQL files kept in the repository and reviewed like code. Applied files are never edited; a fix is a new file.

### D1

- `0001` is Better Auth's schema, generated once with its CLI and committed. Upgrading Better Auth means generating the difference into a new numbered file.
- `0002` onward are ours. Deploys apply pending files from the migrations folder, through Alchemy's D1 resource or `wrangler d1 migrations apply`, which record what ran in D1's own migrations table.
- Before a production migration, note the current Time Travel bookmark, so a bad migration can be undone with a restore.
- D1 enforces foreign keys. A migration that rebuilds a table sets `PRAGMA defer_foreign_keys = on` at its top, and any migration that adds or drops an index ends with `PRAGMA optimize`.

### Learner Durable Object

Every learner has its own database, so there is no single place to run a migration. Each object migrates itself the first time it wakes after a deploy.

- Migrations ship in the Worker bundle as an ordered list of `{ id, sql }`.
- The object's constructor runs, inside `blockConcurrencyWhile`: create `_migrations (id INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)` if missing, read the highest id, then apply each newer migration in its own `transactionSync` together with its ledger row. `PRAGMA user_version` isn't available in Durable Object SQLite, which is why the ledger is a table.
- No request runs until migration finishes, so request code always sees the newest schema. A learner who never returns is never migrated, and costs nothing.
- A failed migration rolls back its transaction, the constructor throws, and the next request retries. The error is logged with the learner id and migration id.

The hard constraint is rollback. If a deploy is rolled back, the old Worker meets objects that the new one already migrated. So every migration is additive, the expand and contract pattern:

1. **Expand:** add tables, nullable columns, or columns with defaults. Old code ignores them.
2. **Migrate:** new code writes both shapes, or backfills lazily when it touches a row.
3. **Contract:** drop the old column two releases later, once no live Worker version reads it.

SQLite's `ALTER TABLE` covers adding, renaming and dropping columns. A change it can't make, such as altering a constraint, needs the twelve-step table rebuild, which rewrites every row of that table in every learner's object. Cost shaped the schema here: rebuilding `events` for a learner with 20,000 events writes those rows and both index entries for each, about 60,000 rows or $0.06, and across a million learners about $60,000. That is why enums carry no `CHECK`, why type-specific fields live in `events.data`, and why rebuilds of large tables are ruled out.

Two kinds of change need no schema migration at all:

- **Rule or scheduler changes** bump `projection_version`. A skill whose `skill_state.projection_version` is older is rebuilt from `events_by_skill` the next time it's read, so the cost is spread across real use.
- **Event shape changes** bump the event's `schema_version`. Stored events are never rewritten; code upcasts old versions to the current shape when it reads them.

Tests: a fixture database for every past schema version is migrated to the newest and compared with a fresh install through `PRAGMA table_xinfo` and `PRAGMA index_list`. The previous release's code runs its test suite against the newest schema, which catches a migration that isn't additive.

Recovery: each object keeps 30 days of point-in-time recovery. A damaged learner can be restored with `getBookmarkForTime` and `onNextSessionRestoreBookmark`, one object at a time.

## Retention, compaction, export and deletion

Nothing here sets an alarm of its own. Short-lived rows are pruned on the next write to the same object, at most 100 rows per pass, so an idle learner costs nothing and no alarm is written just to clean up. D1 rows are pruned by the daily cron.

| Data | Kept for | Removed by |
| --- | --- | --- |
| `idempotency` | 24 hours; derived keys 10 minutes | Prune on write: `DELETE … WHERE expires_at < ? LIMIT 100` |
| `revoked_credentials` | 1 day | Prune on write |
| `outbox` | Until sent | Deleted on success; after 7 days of failures, logged and dropped |
| `audit` | 400 days | Prune on write by `audit_id`, which rises with `at` |
| `payloads` text | Until the learner forgets it or deletes the account | Forgetting sets `ciphertext` to NULL; the event row stays |
| Full answers | Only while `keep_full_answers` is on | Turning it off forgets existing full answers |
| `chat_threads` | Capped at 1 MB per topic | Oldest turns trimmed on write |
| `events` and projections | The life of the account, within the 500,000-event quota | Account deletion |
| `credentials` | Until revoked or expired, plus 30 days | Prune on write |
| D1 `tombstones` | 90 days | Daily cron |
| R2 exports | 7 days | R2 lifecycle rule |

Compaction: the event log needs none. At 50 checks a day the 500,000-event quota lasts about 27 years, and a learner with 20,000 events uses roughly 8 MB, about $0.002 a month at $0.20 per GB-month. Snapshots aren't needed either, because the projection tables already are the snapshot; replay happens only for a skill whose rules changed.

### Export

The export covers the right of access and data portability (GDPR articles 15 and 20).

1. The learner asks in the app; the object writes `export_requested` to `audit` and refuses a second export within 24 hours using `last_export_at`.
2. The object streams events in `seq` order, 500 at a time, with projections and decrypted payloads, into a JSON Lines file in R2.
3. The app shows a signed download link valid for 24 hours; the file is deleted after 7 days.

Reading a learner's whole database once costs rows read only, which is a rounding error.

### Deletion

Deletion covers the right to erasure (GDPR article 17). The learner asks; D1 sets `learners.status = 'deleting'` and `delete_after` to 7 days out, and the object writes `deletion_requested` to `audit`. Cancelling inside the window reverses both. When the window ends, the daily cron starts a Workflow per learner whose steps are each safe to repeat:

1. Delete the learner's wrapped data key from `KEYS_KV`. From this moment every encrypted payload, including copies in point-in-time recovery, is unreadable.
2. Revoke every OAuth grant with `listUserGrants` and `revokeGrant`.
3. Call `storage.deleteAll()` on the object, which with a compatibility date of 2026-02-24 or later also deletes its alarm.
4. Delete the learner's exports from R2.
5. In one D1 batch: delete `learner_alarms`, `learners` and the Better Auth rows, and insert a tombstone.

An object creates its `learner` row only when sign-up calls it, never on an ordinary request, so a late request with an old token finds an empty object and is refused rather than bringing the learner back.

What remains after deletion, which the privacy policy should state:

- Topic and skill names, misconception codes and event metadata are stored in plain text so they can be sorted and shown. They survive in the object's point-in-time recovery for up to 30 days. All free text the learner or their agent writes lives in `payloads` and is shredded at step 1.
- The user's email in Better Auth's table survives in D1 Time Travel for up to 30 days.
- The tombstone keeps the learner id, jurisdiction and dates for 90 days, as proof of deletion.

## Effect Schema mapping

Each table has one Row schema. Its encoded side is exactly what SQLite returns: numbers, strings, 0 or 1, JSON text, bytes. Its decoded side is the domain type. Repositories decode every row they read and encode every row they write, so nothing outside a repository sees a raw column.

| Column shape | Encoded | Decoded |
| --- | --- | --- |
| `*_at` times | `INTEGER` milliseconds | `DateTime.Utc` |
| `0`/`1` flags | `INTEGER` | `boolean` |
| Public ids | `TEXT` | Branded strings checked by prefix: `LearnerId`, `TopicId`, `SkillId` |
| `card`, `data`, `prerequisite_ids`, `result` | `TEXT` holding JSON | The parsed schema, through a parse-JSON transform |
| `token_hash`, `args_hash`, `ciphertext` | `BLOB` | `Uint8Array` |
| Enum columns such as `actor_kind` | `TEXT` | A literal union, so a bad value fails on decode, not in SQL |

Column names stay snake\_case in SQL and become camelCase in TypeScript through the SQL client's query-name and result-name transforms, so no repository maps fields by hand.

A sketch, to check against the pinned Effect 4 release before use:

```ts
const SkillId = Schema.String.pipe(Schema.startsWith("sk_"), Schema.brand("SkillId"))
const Millis = Schema.DateTimeUtcFromNumber
const Flag = Schema.BooleanFromNumber            // 0 | 1 <-> boolean

class SkillStateRow extends Schema.Class<SkillStateRow>("SkillStateRow")({
  skillId: SkillId,
  topicId: TopicId,
  level: Schema.Int.pipe(Schema.between(0, 5)),
  scheduler: Schema.Literal("ladder", "fsrs6"),
  card: Schema.parseJson(SchedulerCard),        // owned by ReviewScheduler
  dueAt: Schema.NullOr(Millis),
  finalDueAt: Schema.NullOr(Millis),
  lastRatedDay: Schema.NullOr(LocalDay),
  lastSeq: Schema.Int,
  projectionVersion: Schema.Int,
  version: Schema.Int,
  // …
}) {}
```

Events decode in two steps. The row decodes into an envelope whose `data` is still unknown JSON; then `(type, schema_version)` selects a decoder that upcasts the payload to the current version of a tagged union. Old versions stay in the code as decoders only, so every event ever stored can still be read.

Two rules come from the platform rather than from Effect:

- **Encode and encrypt before the transaction.** Durable Object `transactionSync` takes a synchronous function, and WebCrypto encryption is asynchronous. So a write decodes its input, computes the new projection, encrypts any payload and encodes every row first, then runs all the statements in one `transactionSync` with no awaits.
- **D1 writes go through `batch()`**, which is one transaction. Better Auth's tables are read and written only through Better Auth; our code has no Row schemas for them.

A schema drift test opens a freshly migrated database and checks that every Row schema's fields match `PRAGMA table_xinfo` for its table, in both directions.

## Scaling

The learner objects scale by themselves: each learner is one database, far from its limits. At the quotas of 500,000 events and 200 MB a learner uses 2% of the 10 GB object limit, and one person tutoring never comes near an object's soft limit of about 1,000 requests a second. The only shared store is D1, and the design keeps it off every agent request.

### D1 headroom

- **Size:** each learner costs D1 about 1 to 2 KB across Better Auth's rows, `learners` and `learner_alarms`. The 10 GB limit, which can't be raised, holds several million learners.
- **Writes:** D1 is single-threaded, so write rate is the limit that matters. Per learner it sees a sign-up, a few web sign-ins, at most a few alarm-index updates a day (only when the next alarm moves by more than 15 minutes), and a deletion. A million learners works out to tens of writes a second on average.
- **Reads:** the web app reads through the Sessions API, so reads can go to replicas while a learner's own writes stay consistent through the bookmark. Read replication is in beta; without it the primary carries the reads, which at this volume it can.
- **Sign-in sessions:** Better Auth's session lookup is the most frequent D1 read. Its cookie cache, a short-lived signed cookie holding the session, would cut most of those reads; check the option name against the pinned Better Auth version.

### When one D1 isn't enough

Watch database size and write latency, and split before either nears its limit. Split the tutor tables first: `learners`, `learner_alarms` and `tombstones` shard by a hash of `learner_id` into N databases, and the daily cron sweeps each shard. Agent requests don't change, since they never touch D1. Better Auth's tables stay in one database, because sign-in looks a user up by email across everyone, and on their own they hold roughly ten million users.

### Cost shaped these choices

Rows written cost $1.00 per million and rows read $0.001 per million, in both D1 and Durable Object SQLite, so the design spends reads to save writes.

| Choice | Cost it avoids |
| --- | --- |
| One secondary index in the learner object | An index entry written on every check, for each extra index |
| `event_id` as the idempotency key | Two rows per check in an idempotency table |
| Counters on `learner` | `COUNT(*)` scans on every quota check |
| Personal tokens checked in the object, cached in memory | A D1 read on every agent request |
| Rate limits in memory, daily cap on `learner` | A rate-limit row written on every request |
| `learner_alarms` written only when the time moves by 15 minutes or more, plus a daily sweep | A D1 write on most checks and an hourly sweep of the whole table |
| Pruning on write, no cleanup alarms | One written row per alarm set |
| No `CHECK` on enums, flexible `events.data` | Table rebuilds across every learner's object |
| `last_used_at` written at most hourly | A credential row written on every request |

The result is 5 rows written for a check without text and 6 with it, and no D1 access on an agent request.

## Changes to the system design

The table design needs these edits to "Socratic tutor: system design".

1. **Personal tokens live in the learner object.** The token carries the learner id and jurisdiction in clear, then the secret and a checksum, so the Worker routes it without D1. The object checks the SHA-256 hash against `credentials`, cached in memory.
2. **OAuth stays entirely in Workers KV.** workers-oauth-provider stores only in KV, so D1 holds no OAuth tables and no token hashes. The provider's user id is the learner id. A revoked grant is copied to the object's `revoked_credentials` for a day, to cover KV propagation.
3. **Wrapped data keys move to a `KEYS_KV` namespace.** In D1, Time Travel would keep a deleted key restorable for 30 days and undo crypto-shredding.
4. **Security events go to the learner object's `audit` table.** D1 keeps no audit log.
5. **D1 holds Better Auth's tables plus `learners`, `learner_alarms` and `tombstones`.** Nothing on an agent request reads it.
6. **Migrations are plain SQL, without Drizzle.** D1 uses numbered files; each learner object applies bundled migrations on wake and records them in `_migrations`. The object's `meta` table becomes the single-row `learner` table, and `chat_turns` becomes `chat_threads`, one encrypted history per topic.
7. **`record_check` is idempotent through `events.event_id`.** The write path's idempotency lookup becomes a lookup on that unique index; the `idempotency` table serves only tools without an event id.
8. **The alarm sweep runs daily, not hourly.** The object writes `learner_alarms` only when its next alarm moves by 15 minutes or more, and no alarm is set just for cleanup.
9. **Per-minute rate limits are in memory;** the daily cap is two columns on `learner`.
10. **A learner object is created only by sign-up.** Deletion follows the five-step Workflow in the retention section, starting with the key in `KEYS_KV`.
11. **The privacy policy should say what outlives deletion:** plain topic and skill names in point-in-time recovery for up to 30 days, the email in D1 Time Travel for up to 30 days, and the tombstone for 90 days.
12. **The M0 spike adds three checks:** that D1 and Durable Object SQLite accept `STRICT` and `WITHOUT ROWID` tables, and that `PRAGMA table_xinfo` works in both for the drift test.

## Sources

- Cloudflare D1: [limits](https://developers.cloudflare.com/d1/platform/limits/), [pricing](https://developers.cloudflare.com/d1/platform/pricing/), [read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/), [database API](https://developers.cloudflare.com/d1/worker-api/d1-database/), [foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/), [SQL statements](https://developers.cloudflare.com/d1/sql-api/sql-statements/), [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
- Durable Objects: [SQLite storage API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [limits](https://developers.cloudflare.com/durable-objects/platform/limits/), [alarms](https://developers.cloudflare.com/durable-objects/api/alarms/)
- [workers-oauth-provider](https://github.com/cloudflare/workers-oauth-provider)
- [Better Auth database concepts](https://www.better-auth.com/docs/concepts/database)
- SQLite: [STRICT tables](https://www.sqlite.org/stricttables.html), [WITHOUT ROWID](https://www.sqlite.org/withoutrowid.html), [ALTER TABLE](https://www.sqlite.org/lang_altertable.html)
- The cost thread's "Tutor cost at scale" and the project's research notes
