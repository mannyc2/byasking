import { Context, DateTime, Effect, Layer, Option } from "effect"
import { eq, sql } from "drizzle-orm"
import { LearnerId, PROJECTION_VERSION, TextRejected } from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { learner } from "../db/schema.ts"
import { nowMs } from "../db/time.ts"

export interface LearnerSettings {
  readonly learnerId: LearnerId
  readonly timeZone: string
  readonly nudgesEnabled: boolean
  readonly projectionVersion: number
}

export interface LearnerCounters {
  readonly events: number
  readonly enrolments: number
  readonly skills: number
  readonly turns: number
  /** UTF-8 bytes of every stored turn's text. */
  readonly turnBytes: number
}

const SINGLETON = 1

/**
 * The learner's own settings, in the object: the time zone every check without one falls back to, whether review
 * nudges go out, and the counters quotas read. Reading them costs no D1 call.
 */
export class LearnerSettingsRepo extends Context.Service<
  LearnerSettingsRepo,
  {
    /**
     * Creates the settings row on the object's first activation; later calls leave it alone. A new learner's empty
     * tables already match their empty log, so the row starts at this build's projection version.
     */
    readonly ensure: (learnerId: LearnerId) => Effect.Effect<LearnerSettings, DbError>
    readonly getSettings: Effect.Effect<LearnerSettings, DbError>
    readonly getTimeZone: Effect.Effect<string, DbError>
    readonly setTimeZone: (timeZone: string) => Effect.Effect<void, DbError | TextRejected>
    readonly setNudges: (enabled: boolean) => Effect.Effect<void, DbError>
    readonly setProjectionVersion: (version: number) => Effect.Effect<void, DbError>
    readonly counters: Effect.Effect<LearnerCounters, DbError>
    readonly addCounts: (delta: Partial<LearnerCounters>) => Effect.Effect<void, DbError>
    readonly setCounts: (
      counts: Pick<LearnerCounters, "events" | "enrolments" | "skills">
    ) => Effect.Effect<void, DbError>
  }
>()("@tutor/learner-store/repos/learnerSettings/LearnerSettingsRepo") {
  static readonly layer = Layer.effect(
    LearnerSettingsRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const row = db
        .select()
        .from(learner)
        .where(eq(learner.id, SINGLETON))
        .limit(1)
        .pipe(
          Effect.flatMap((rows) =>
            Option.match(Option.fromNullishOr(rows[0]), {
              onNone: () => Effect.die("The learner's settings row is missing: ensure runs on activation"),
              onSome: Effect.succeed
            })
          )
        )
      const getSettings = row.pipe(
        Effect.map((r): LearnerSettings => ({
          learnerId: LearnerId.make(r.learnerId),
          timeZone: r.timeZone,
          nudgesEnabled: r.nudgesEnabled,
          projectionVersion: r.projectionVersion
        })),
        Effect.withSpan("LearnerSettingsRepo.getSettings")
      )

      const ensure = Effect.fn("LearnerSettingsRepo.ensure")(function* (learnerId: LearnerId) {
        yield* db
          .insert(learner)
          .values({ id: SINGLETON, learnerId, projectionVersion: PROJECTION_VERSION, createdAt: yield* nowMs })
          .onConflictDoNothing()
        return yield* getSettings
      })

      const update = (set: Partial<typeof learner.$inferInsert>) =>
        Effect.asVoid(db.update(learner).set(set).where(eq(learner.id, SINGLETON)))

      const setTimeZone = Effect.fn("LearnerSettingsRepo.setTimeZone")(function* (timeZone: string) {
        if (Option.isNone(DateTime.zoneMakeNamed(timeZone))) {
          return yield* new TextRejected({
            field: "timeZone",
            reason: "it isn't an IANA time zone such as Europe/Paris"
          })
        }
        yield* update({ timeZone })
      })

      const addCounts = Effect.fn("LearnerSettingsRepo.addCounts")(function* (delta: Partial<LearnerCounters>) {
        yield* db
          .update(learner)
          .set({
            eventCount: sql`${learner.eventCount} + ${delta.events ?? 0}`,
            enrolmentCount: sql`${learner.enrolmentCount} + ${delta.enrolments ?? 0}`,
            skillCount: sql`${learner.skillCount} + ${delta.skills ?? 0}`,
            turnCount: sql`${learner.turnCount} + ${delta.turns ?? 0}`,
            turnBytes: sql`${learner.turnBytes} + ${delta.turnBytes ?? 0}`
          })
          .where(eq(learner.id, SINGLETON))
      })

      const setCounts = Effect.fn("LearnerSettingsRepo.setCounts")(function* (
        counts: Pick<LearnerCounters, "events" | "enrolments" | "skills">
      ) {
        yield* update({ eventCount: counts.events, enrolmentCount: counts.enrolments, skillCount: counts.skills })
      })

      return LearnerSettingsRepo.of({
        ensure,
        getSettings,
        getTimeZone: Effect.map(getSettings, (s) => s.timeZone),
        setTimeZone,
        setNudges: (nudgesEnabled) => update({ nudgesEnabled }).pipe(Effect.withSpan("LearnerSettingsRepo.setNudges")),
        setProjectionVersion: (projectionVersion) => update({ projectionVersion }),
        counters: Effect.map(row, (r) => ({
          events: r.eventCount,
          enrolments: r.enrolmentCount,
          skills: r.skillCount,
          turns: r.turnCount,
          turnBytes: r.turnBytes
        })),
        addCounts,
        setCounts
      })
    })
  )
}
