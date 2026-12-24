import { Context, Duration, Effect, Layer, Option, Predicate, Schema } from "effect"
import { SqlClient } from "effect/sql/SqlClient"
import type { Row } from "effect/sql/SqlConnection"
import type { SqlError } from "effect/sql/SqlError"
import type { Fragment } from "effect/sql/Statement"
import { CourseId, DiagramId, DiagramRevision, SessionHandle, SkillId } from "@tutor/domain"
import { LearnerAnswer, OwnNode, StageBeat, StageSteer } from "@tutor/domain/beat"
import type { LiveChange } from "@tutor/core"
import { type StageChange, type StageRows, StageStore } from "@tutor/core/ports/StageStore"
import { LearnerDb } from "../db/client.ts"
import { nowMs } from "../db/time.ts"
import { LiveHub } from "../live.ts"
import { STAGE_TABLES } from "./projection.ts"
import { SESSION_STALE_AFTER } from "./sessions.ts"

/** A learner's stages, whole. */
export interface StageExport {
  readonly beats: ReadonlyArray<StageBeat>
  readonly answers: ReadonlyArray<LearnerAnswer>
  readonly ownNodes: ReadonlyArray<OwnNode>
  readonly steers: ReadonlyArray<StageSteer>
}

// Each row holds its value whole, as JSON, beside the columns it's found by.
const bodies = <A, I>(value: Schema.Codec<A, I>) => {
  const body = Schema.fromJsonString(value)
  const decode = Schema.decodeUnknownEffect(body)
  return {
    read: (rows: ReadonlyArray<Row>) => Effect.forEach(rows, (row) => decode(row["body"]), { concurrency: 1 }),
    write: Schema.encodeEffect(body)
  }
}
const [beat, answer] = [bodies(StageBeat), bodies(LearnerAnswer)]
const [own, steer] = [bodies(OwnNode), bodies(StageSteer)]

const decodeSessions = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ session_id: SessionHandle, course_id: CourseId }))
)
const decodeSkills = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ skill_id: SkillId })))

const isSqlError = (error: unknown): error is SqlError => Predicate.isTagged(error, "SqlError")

/** Both Drizzle drivers keep the Effect SQL client they run on, though their shared type doesn't say so. */
const hasClient = <D extends object>(db: D): db is D & { readonly $client: SqlClient } =>
  "$client" in db && Predicate.hasProperty(db.$client, "withTransaction")

/**
 * A learner's stages: each session's beats, what they answered, and what of theirs stays on a course's maps. Its tables
 * are its own, made here rather than by the migrations. Whether a session is open, it reads from `sessions`.
 */
export class BeatsRepo extends Context.Service<
  BeatsRepo,
  StageRows & {
    /** Creates the stage's tables if they aren't there yet. */
    readonly ensureTables: Effect.Effect<void>
    /** Drops all that a course had on its stage. For when the course is deleted. */
    readonly forgetCourse: (courseId: CourseId) => Effect.Effect<void>
    /** Every row of every stage, oldest first, for the learner's export. */
    readonly exportAll: Effect.Effect<StageExport>
  }
>()("@tutor/learner-store/repos/beats/BeatsRepo") {
  /** The repository with its tables in place. */
  static readonly layer = Layer.effect(
    BeatsRepo,
    Effect.gen(function* () {
      const sql = yield* SqlClient

      const ensureTables = sql
        .withTransaction(
          Effect.gen(function* () {
            yield* sql`CREATE TABLE IF NOT EXISTS stage_beats (
              beat_id TEXT PRIMARY KEY, session_id TEXT NOT NULL, course_id TEXT NOT NULL, seq INTEGER NOT NULL,
              body TEXT NOT NULL
            )`
            yield* sql`CREATE UNIQUE INDEX IF NOT EXISTS stage_beats_order ON stage_beats (session_id, seq)`
            yield* sql`CREATE TABLE IF NOT EXISTS stage_answers (
              seq INTEGER PRIMARY KEY, answer_id TEXT NOT NULL UNIQUE, session_id TEXT NOT NULL,
              course_id TEXT NOT NULL, body TEXT NOT NULL
            )`
            yield* sql`CREATE INDEX IF NOT EXISTS stage_answers_session ON stage_answers (session_id, seq)`
            yield* sql`CREATE TABLE IF NOT EXISTS stage_own_nodes (
              seq INTEGER PRIMARY KEY, node_id TEXT NOT NULL UNIQUE, course_id TEXT NOT NULL, body TEXT NOT NULL
            )`
            yield* sql`CREATE INDEX IF NOT EXISTS stage_own_nodes_course ON stage_own_nodes (course_id, seq)`
            yield* sql`CREATE TABLE IF NOT EXISTS stage_steers (
              session_id TEXT PRIMARY KEY, course_id TEXT NOT NULL, body TEXT NOT NULL
            )`
          })
        )
        .pipe(Effect.orDie, Effect.withSpan("BeatsRepo.ensureTables"))

      /** The session seen last that's still open: not ended, and not idle so long that it closes itself. */
      const findOpen = Effect.fnUntraced(function* (where: Fragment) {
        const since = (yield* nowMs) - Duration.toMillis(SESSION_STALE_AFTER)
        const rows = yield* sql`SELECT session_id, course_id FROM sessions
          WHERE ${where} AND ended_at IS NULL AND last_seen_at >= ${since}
          ORDER BY last_seen_at DESC, started_at DESC LIMIT 1`
        return Option.fromNullishOr((yield* decodeSessions(rows))[0])
      })

      const ownNodes = (courseId: CourseId) =>
        sql`SELECT body FROM stage_own_nodes WHERE course_id = ${courseId} ORDER BY seq`.pipe(Effect.flatMap(own.read))

      const load = Effect.fn("BeatsRepo.load")(function* (sessionId: SessionHandle) {
        const open = yield* findOpen(sql`session_id = ${sessionId}`)
        const here = sql`session_id = ${sessionId} ORDER BY seq`
        const beats = yield* beat.read(yield* sql`SELECT body FROM stage_beats WHERE ${here}`)
        const answers = yield* answer.read(yield* sql`SELECT body FROM stage_answers WHERE ${here}`)
        const steers = yield* steer.read(yield* sql`SELECT body FROM stage_steers WHERE session_id = ${sessionId}`)
        const kept = { beats, answers, steer: Option.fromNullishOr(steers[0]) }
        if (Option.isNone(open)) return { ...kept, session: Option.none(), ownNodes: [] }
        const courseId = open.value.course_id
        const skills = yield* decodeSkills(yield* sql`SELECT skill_id FROM skill_state WHERE course_id = ${courseId}`)
        return {
          ...kept,
          session: Option.some({ sessionId, courseId, skills: skills.map((row) => row.skill_id) }),
          ownNodes: yield* ownNodes(courseId)
        }
      }, Effect.orDie)

      const save = Effect.fn("BeatsRepo.save")(function* (sessionId: SessionHandle, change: StageChange) {
        if (change.beat !== undefined) {
          const { beatId, courseId, seq } = change.beat
          const body = yield* beat.write(change.beat)
          yield* sql`INSERT INTO stage_beats ${sql.insert({ beat_id: beatId, session_id: sessionId, course_id: courseId, seq, body })}
            ON CONFLICT (beat_id) DO UPDATE SET body = excluded.body`
        }
        if (change.answer !== undefined) {
          const body = yield* answer.write(change.answer)
          yield* sql`INSERT INTO stage_answers (answer_id, session_id, course_id, body)
            SELECT ${change.answer.answerId}, session_id, course_id, ${body} FROM sessions WHERE session_id = ${sessionId}
            ON CONFLICT (answer_id) DO NOTHING`
        }
        for (const node of change.ownNodes ?? []) {
          const row = { node_id: node.nodeId, course_id: node.courseId, body: yield* own.write(node) }
          yield* sql`INSERT INTO stage_own_nodes ${sql.insert(row)} ON CONFLICT (node_id) DO NOTHING`
        }
        if (change.steer !== undefined) {
          const body = yield* steer.write(change.steer)
          yield* sql`INSERT INTO stage_steers (session_id, course_id, body)
            SELECT session_id, course_id, ${body} FROM sessions WHERE session_id = ${sessionId}
            ON CONFLICT (session_id) DO UPDATE SET body = excluded.body`
        }
        if (change.removed !== undefined) yield* sql`DELETE FROM stage_own_nodes WHERE node_id = ${change.removed}`
        // Anything that happens on its stage keeps a session alive, as its checks do.
        yield* sql`UPDATE sessions SET last_seen_at = max(last_seen_at, ${yield* nowMs}) WHERE session_id = ${sessionId}`
      }, Effect.orDie)

      const openSession = Effect.fn("BeatsRepo.openSession")(function* (courseId: CourseId) {
        return Option.map(yield* findOpen(sql`course_id = ${courseId}`), (row) => row.session_id)
      }, Effect.orDie)

      const forgetCourse = Effect.fn("BeatsRepo.forgetCourse")(
        function* (courseId: CourseId) {
          yield* Effect.forEach(STAGE_TABLES, (table) => sql`DELETE FROM ${sql(table)} WHERE course_id = ${courseId}`, {
            concurrency: 1
          })
        },
        sql.withTransaction,
        Effect.orDie
      )

      const exportAll = Effect.gen(function* () {
        return {
          beats: yield* beat.read(yield* sql`SELECT body FROM stage_beats ORDER BY session_id, seq`),
          answers: yield* answer.read(yield* sql`SELECT body FROM stage_answers ORDER BY seq`),
          ownNodes: yield* own.read(yield* sql`SELECT body FROM stage_own_nodes ORDER BY seq`),
          steers: yield* steer.read(yield* sql`SELECT body FROM stage_steers ORDER BY session_id`)
        }
      }).pipe(Effect.orDie, Effect.withSpan("BeatsRepo.exportAll"))

      yield* ensureTables
      return BeatsRepo.of({
        ensureTables,
        forgetCourse,
        exportAll,
        atomic: (write) => Effect.catchIf(sql.withTransaction(write), isSqlError, Effect.die),
        load,
        save,
        openSession,
        ownNodes: (courseId) => Effect.orDie(ownNodes(courseId))
      })
    })
  )
}

/** The stage's tables over the learner's own database, so a stage write and a check share one connection. */
export const LearnerSql: Layer.Layer<SqlClient, never, LearnerDb> = Layer.effect(
  SqlClient,
  LearnerDb.use(({ db }) =>
    hasClient(db)
      ? Effect.succeed(db.$client)
      : Effect.die(
          new Error("The learner's Drizzle database has no SQL client. Build it with a Drizzle SQLite driver.")
        )
  )
)

/** What a write to the stage tells the learner's open pages: which beat is up, as the board's change. */
export const beatChanged = ({ beatId, courseId, revision }: StageBeat): LiveChange => ({
  _tag: "DiagramChanged",
  diagramId: DiagramId.make(beatId),
  courseId,
  revision: DiagramRevision.make(revision)
})

/** `StageStore` over the repository, telling `changed` what moved after each write that went through. */
export const stageOver = (
  rows: BeatsRepo["Service"],
  changed: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>
): StageStore["Service"] => StageStore.over(rows, (current) => changed([beatChanged(current)]))

/** `StageStore` over the repository. Each write tells the learner's open pages which beat is up. */
export const StageStoreSqlite: Layer.Layer<StageStore, never, BeatsRepo | LiveHub> = Layer.effect(
  StageStore,
  Effect.gen(function* () {
    const { publish } = yield* LiveHub
    return stageOver(yield* BeatsRepo, publish)
  })
)
