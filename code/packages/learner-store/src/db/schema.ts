import { sql } from "drizzle-orm"
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

/**
 * One learner's Durable Object SQLite database: everything about their learning, their tokens and their settings.
 * Times are epoch milliseconds; JSON columns hold Schema-encoded values and are decoded at the repository edge.
 */

/** The single settings row (`id = 1`), with counters so quotas don't need `count(*)`. */
export const learner = sqliteTable(
  "learner",
  {
    id: integer("id").primaryKey(),
    learnerId: text("learner_id").notNull(),
    /** What the tutor calls them. Null until they say. */
    name: text("name"),
    timeZone: text("time_zone").notNull().default("UTC"),
    projectionVersion: integer("projection_version").notNull().default(0),
    /** Off until the learner asks for them. */
    nudgesEnabled: integer("nudges_enabled", { mode: "boolean" }).notNull().default(false),
    /** When in their day a nudge goes out, `HH:MM` in `time_zone`. */
    nudgeTime: text("nudge_time").notNull().default("08:30"),
    /** How their pages look: theme, motion and reading pace. Null until they choose. */
    appearance: text("appearance", { mode: "json" }).$type<unknown>(),
    eventCount: integer("event_count").notNull().default(0),
    enrolmentCount: integer("enrolment_count").notNull().default(0),
    skillCount: integer("skill_count").notNull().default(0),
    turnCount: integer("turn_count").notNull().default(0),
    /** UTF-8 bytes of every transcript turn's text. */
    turnBytes: integer("turn_bytes").notNull().default(0),
    createdAt: integer("created_at").notNull()
  },
  (t) => [check("learner_singleton", sql`${t.id} = 1`)]
)

/** Personal tokens. Only the SHA-256 is kept; revoking is one row update, effective on the next call. */
export const credentials = sqliteTable("credentials", {
  tokenId: text("token_id").primaryKey(),
  name: text("name").notNull(),
  agent: text("agent").notNull(),
  hash: text("hash").notNull().unique(),
  prefix: text("prefix").notNull(),
  lastFour: text("last_four").notNull(),
  scopes: text("scopes", { mode: "json" }).$type<ReadonlyArray<string>>().notNull(),
  createdAt: integer("created_at").notNull(),
  expiresAt: integer("expires_at"),
  lastUsedAt: integer("last_used_at"),
  revokedAt: integer("revoked_at")
})

export const events = sqliteTable(
  "events",
  {
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    eventId: text("event_id").notNull(),
    part: integer("part").notNull().default(0),
    schemaVersion: integer("schema_version").notNull(),
    occurredAt: integer("occurred_at").notNull(),
    recordedAt: integer("recorded_at").notNull(),
    actor: text("actor", { mode: "json" }).$type<unknown>().notNull(),
    type: text("type").notNull(),
    data: text("data", { mode: "json" }).$type<unknown>().notNull()
  },
  (t) => [uniqueIndex("events_event_part").on(t.eventId, t.part)]
)

export const enrolments = sqliteTable("enrolments", {
  courseId: text("course_id").primaryKey(),
  title: text("title").notNull(),
  version: integer("version").notNull(),
  skillOrder: text("skill_order", { mode: "json" }).$type<ReadonlyArray<string>>().notNull().default([]),
  lastNextStep: text("last_next_step"),
  lastFocusNext: text("last_focus_next"),
  enrolledAt: integer("enrolled_at").notNull(),
  deletedAt: integer("deleted_at")
})

/** With `enrolments` and the open `sessions`, the projection: kept in step with the events in each write's transaction. */
export const skillState = sqliteTable(
  "skill_state",
  {
    courseId: text("course_id").notNull(),
    skillId: text("skill_id").notNull(),
    name: text("name").notNull(),
    prerequisites: text("prerequisites", { mode: "json" }).$type<ReadonlyArray<string>>().notNull(),
    level: integer("level").notNull(),
    card: text("card", { mode: "json" }).$type<unknown>().notNull(),
    dueAt: integer("due_at"),
    lastRatedDay: text("last_rated_day"),
    evidence: text("evidence", { mode: "json" }).$type<ReadonlyArray<unknown>>().notNull().default([]),
    lastEvidenceAt: integer("last_evidence_at"),
    misconceptions: text("misconceptions", { mode: "json" }).$type<ReadonlyArray<string>>().notNull(),
    version: integer("version").notNull(),
    projectionVersion: integer("projection_version").notNull()
  },
  (t) => [primaryKey({ columns: [t.courseId, t.skillId] }), index("skill_state_due").on(t.dueAt)]
)

export const sessions = sqliteTable(
  "sessions",
  {
    sessionId: text("session_id").primaryKey(),
    courseId: text("course_id").notNull(),
    tokenId: text("token_id").notNull(),
    client: text("client").notNull().default(""),
    agent: text("agent").notNull(),
    startedAt: integer("started_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
    endedAt: integer("ended_at"),
    focusNext: text("focus_next"),
    nextStep: text("next_step")
  },
  (t) => [index("sessions_open").on(t.courseId, t.endedAt, t.lastSeenAt)]
)

export const idempotency = sqliteTable(
  "idempotency",
  {
    key: text("key").primaryKey(),
    tool: text("tool").notNull(),
    argsHash: text("args_hash").notNull(),
    /** JSON, kept as text: a write that answers nothing stores `null`, which a JSON column would turn into NULL. */
    result: text("result").notNull(),
    createdAt: integer("created_at").notNull()
  },
  (t) => [index("idempotency_created").on(t.createdAt)]
)

/** GCRA buckets: the theoretical arrival time of the next allowed call, per key. */
export const rateBuckets = sqliteTable("rate_buckets", {
  key: text("key").primaryKey(),
  tat: integer("tat").notNull()
})

export const diagrams = sqliteTable(
  "diagrams",
  {
    diagramId: text("diagram_id").primaryKey(),
    courseId: text("course_id").notNull(),
    skillId: text("skill_id").notNull(),
    revision: integer("revision").notNull(),
    body: text("body", { mode: "json" }).$type<unknown>().notNull(),
    updatedAt: integer("updated_at").notNull()
  },
  (t) => [index("diagrams_course").on(t.courseId)]
)

// The stage: each session's beats, what the learner answered, which way they steered it, and the nodes of theirs that
// stay on a course's maps. `body` holds the whole value; the other columns are what it's found and ordered by.

export const stageBeats = sqliteTable(
  "stage_beats",
  {
    beatId: text("beat_id").primaryKey(),
    sessionId: text("session_id").notNull(),
    courseId: text("course_id").notNull(),
    seq: integer("seq").notNull(),
    body: text("body", { mode: "json" }).$type<unknown>().notNull()
  },
  (t) => [uniqueIndex("stage_beats_order").on(t.sessionId, t.seq)]
)

export const stageAnswers = sqliteTable(
  "stage_answers",
  {
    seq: integer("seq").primaryKey(),
    answerId: text("answer_id").notNull().unique(),
    sessionId: text("session_id").notNull(),
    courseId: text("course_id").notNull(),
    body: text("body", { mode: "json" }).$type<unknown>().notNull()
  },
  (t) => [index("stage_answers_session").on(t.sessionId, t.seq)]
)

export const stageOwnNodes = sqliteTable(
  "stage_own_nodes",
  {
    seq: integer("seq").primaryKey(),
    nodeId: text("node_id").notNull().unique(),
    courseId: text("course_id").notNull(),
    body: text("body", { mode: "json" }).$type<unknown>().notNull()
  },
  (t) => [index("stage_own_nodes_course").on(t.courseId, t.seq)]
)

/** A session's last steer: a new one replaces it. */
export const stageSteers = sqliteTable("stage_steers", {
  sessionId: text("session_id").primaryKey(),
  courseId: text("course_id").notNull(),
  body: text("body", { mode: "json" }).$type<unknown>().notNull()
})

export const jobs = sqliteTable(
  "jobs",
  {
    jobId: text("job_id").primaryKey(),
    kind: text("kind").notNull(),
    status: text("status", { enum: ["working", "input_required", "completed", "failed", "cancelled"] }).notNull(),
    statusMessage: text("status_message"),
    progress: text("progress", { mode: "json" }).$type<unknown>(),
    ttlMs: integer("ttl_ms"),
    result: text("result", { mode: "json" }).$type<unknown>(),
    error: text("error", { mode: "json" }).$type<unknown>(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull()
  },
  (t) => [index("jobs_created").on(t.createdAt)]
)

/** Turns are keyed by the agent's own session and turn ids, so a retried upload lands once. */
export const transcriptTurns = sqliteTable(
  "transcript_turns",
  {
    turnId: text("turn_id").notNull(),
    externalSessionId: text("external_session_id").notNull(),
    courseId: text("course_id"),
    sessionId: text("session_id"),
    role: text("role", { enum: ["learner", "tutor"] }).notNull(),
    text: text("text").notNull(),
    source: text("source").notNull(),
    occurredAt: integer("occurred_at").notNull()
  },
  (t) => [
    primaryKey({ columns: [t.externalSessionId, t.turnId] }),
    index("transcript_turns_time").on(t.externalSessionId, t.occurredAt)
  ]
)

/** Work that leaves the object after its write commits: review reminders and pseudonymous analytics facts. */
export const outbox = sqliteTable(
  "outbox",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    channel: text("channel", { enum: ["notification", "analytics"] }).notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
    availableAt: integer("available_at").notNull(),
    createdAt: integer("created_at").notNull(),
    dispatchedAt: integer("dispatched_at")
  },
  (t) => [index("outbox_pending").on(t.dispatchedAt, t.availableAt)]
)

/**
 * The learner's own secrets, such as their model key. Each is AES-256-GCM ciphertext under a key the object never
 * stores, with a fresh nonce per write and the learner and name bound in as associated data. `last_four` is the only
 * part a page sees.
 */
export const learnerSecrets = sqliteTable("learner_secrets", {
  name: text("name").primaryKey(),
  /** Base64url. */
  ciphertext: text("ciphertext").notNull(),
  /** The 96-bit nonce, base64url. */
  iv: text("iv").notNull(),
  lastFour: text("last_four").notNull(),
  updatedAt: integer("updated_at").notNull()
})

/**
 * Every grade the learner corrected, with why and who: the log keeps the agent's grade and the voiding, this keeps the
 * reason. `correction_id` is the event id the check was recorded again with.
 */
export const gradeCorrections = sqliteTable(
  "grade_corrections",
  {
    correctionId: text("correction_id").primaryKey(),
    checkId: text("check_id").notNull(),
    courseId: text("course_id").notNull(),
    skillId: text("skill_id").notNull(),
    from: text("from_outcome").notNull(),
    to: text("to_outcome").notNull(),
    grader: text("grader", { mode: "json" }).$type<unknown>().notNull(),
    reason: text("reason"),
    actor: text("actor", { mode: "json" }).$type<unknown>().notNull(),
    correctedAt: integer("corrected_at").notNull()
  },
  (t) => [index("grade_corrections_check").on(t.checkId)]
)
