// Data access. Postgres via the native wire protocol client; migrations at boot.
import { PgClient, PgMigrator } from "@effect/sql-pg"
import { Config, Context, DateTime, Effect, Layer, PubSub, Schedule, Schema, Stream } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { canRaise, Check, Evidence, LearnerId, LevelChangeRefused, Mastery, SkillId, SkillNotFound } from "./domain.ts"
import { ReviewScheduler } from "./scheduler.ts"

export const PgLive = PgClient.layerConfig({
  url: Config.Redacted("DATABASE_URL"),
  maxConnections: Config.succeed(10)
})

export const MigrationsLive = PgMigrator.layer({
  loader: PgMigrator.fromRecord({
    "0001_init": Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      yield* sql`CREATE TABLE mastery (learner_id text, skill_id text, level int NOT NULL DEFAULT 0, stability float8 NOT NULL DEFAULT 0, difficulty float8 NOT NULL DEFAULT 5, due_at timestamptz, reps int NOT NULL DEFAULT 0, lapses int NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL, PRIMARY KEY (learner_id, skill_id))`
    })
  })
})

// Domain events fan out in-process (SSE to the web client, agent, metrics).
export type TutorEvent = { readonly _tag: "CheckRecorded"; readonly learnerId: LearnerId; readonly skillId: SkillId }
export class Events extends Context.Service<Events, PubSub.PubSub<TutorEvent>>()("tutor/Events") {
  static readonly layer = Layer.effect(Events, PubSub.unbounded<TutorEvent>())
}

export class Tutor extends Context.Service<Tutor, {
  recordCheck(learnerId: LearnerId, check: typeof Check.jsonCreate.Type): Effect.Effect<Mastery, SkillNotFound>
  raiseLevel(learnerId: LearnerId, skillId: SkillId): Effect.Effect<Mastery, SkillNotFound | LevelChangeRefused>
  due(learnerId: LearnerId): Effect.Effect<ReadonlyArray<Mastery>>
}>()("tutor/Tutor") {
  static readonly layer = Layer.effect(Tutor, Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    const scheduler = yield* ReviewScheduler
    const events = yield* Events

    const lockMastery = SqlSchema.findOne({
      Request: Schema.Struct({ learnerId: LearnerId, skillId: SkillId }),
      Result: Mastery,
      // FOR UPDATE: two clients recording on the same skill serialize here,
      // which is why an in-process semaphore is not the authority.
      execute: (r) => sql`SELECT * FROM mastery WHERE learner_id = ${r.learnerId} AND skill_id = ${r.skillId} FOR UPDATE`
    })

    // Row-level security: scope every statement in the transaction to one learner.
    const asLearner = <A, E, R>(learnerId: LearnerId, eff: Effect.Effect<A, E, R>) =>
      sql.withTransaction(Effect.andThen(sql`SELECT set_config('app.learner_id', ${learnerId}, true)`, eff))

    const findOrFail = (learnerId: LearnerId, skillId: SkillId) =>
      lockMastery({ learnerId, skillId }).pipe(
        Effect.catchTag("NoSuchElementError", () => Effect.fail(new SkillNotFound({ skillId })))
      )

    const recordCheck = Effect.fn("Tutor.recordCheck")(function*(learnerId: LearnerId, input: typeof Check.jsonCreate.Type) {
      const m = yield* asLearner(learnerId, Effect.gen(function*() {
        const m = yield* findOrFail(learnerId, input.skillId)
        const row = yield* Check.insert.makeEffect({ ...input, learnerId }).pipe(Effect.orDie)
        yield* sql`INSERT INTO checks ${sql.insert(Schema.encodeSync(Check.insert)(row) as any)}`
        const next = yield* scheduler.next(m, input.outcome)
        yield* sql`UPDATE mastery SET due_at = ${DateTime.toDate(next.dueAt)}, stability = ${next.stability}, reps = reps + 1 WHERE learner_id = ${learnerId} AND skill_id = ${input.skillId}`
        return m
      }))
      const event: TutorEvent = { _tag: "CheckRecorded", learnerId, skillId: input.skillId }
      yield* PubSub.publish(events, event)
      return m
    }, (eff) => eff.pipe(
      // Retry only transient DB failures; domain errors pass straight through.
      Effect.retry({ schedule: Schedule.exponential("50 millis").pipe(Schedule.jittered), times: 3, while: (e) => e._tag === "SqlError" }),
      Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
    ))

    const raiseLevel = Effect.fn("Tutor.raiseLevel")(function*(learnerId: LearnerId, skillId: SkillId) {
      return yield* asLearner(learnerId, Effect.gen(function*() {
        const m = yield* findOrFail(learnerId, skillId)
        const evidence = yield* sql<Evidence>`SELECT kind, outcome, prompted, to_char(created_at, 'YYYY-MM-DD') AS day FROM checks WHERE learner_id = ${learnerId} AND skill_id = ${skillId} AND created_at > now() - interval '30 days'`
        const today = DateTime.formatIsoDateUtc(yield* DateTime.now)
        const decision = canRaise(m.level, evidence, today)
        if (decision._tag === "Refused") return yield* new LevelChangeRefused({ missing: decision.missing })
        yield* sql`UPDATE mastery SET level = ${decision.to} WHERE learner_id = ${learnerId} AND skill_id = ${skillId}`
        return { ...m, level: decision.to } as Mastery
      }))
    }, (eff) => Effect.catchTags(eff, { SqlError: Effect.die, SchemaError: Effect.die }))

    const due = Effect.fn("Tutor.due")(function*(learnerId: LearnerId) {
      return yield* SqlSchema.findAll({
        Request: LearnerId,
        Result: Mastery,
        execute: (id) => sql`SELECT * FROM mastery WHERE learner_id = ${id} AND due_at <= now() ORDER BY due_at`
      })(learnerId)
    }, Effect.orDie)

    return Tutor.of({ recordCheck, raiseLevel, due })
  }))
}

// Cross-instance live updates: Postgres NOTIFY -> listen queue -> Stream (served as SSE).
export const learnerUpdates = (learnerId: LearnerId) =>
  Stream.unwrap(Effect.gen(function*() {
    const pg = yield* PgClient.PgClient
    const queue = yield* pg.listen(`learner_${learnerId}`)
    return Stream.fromQueue(queue)
  }))
