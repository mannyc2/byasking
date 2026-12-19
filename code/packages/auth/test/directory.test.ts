import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Layer, Option } from "effect"
import { SecureRandom } from "effect/crypto"
import { TestClock } from "effect/testing"
import { sql } from "drizzle-orm"
import { LearnerId } from "@tutor/domain"
import { AccountDirectory, AuthDb } from "../src/index.ts"
import { AuthDbMemory } from "../src/db/memory.ts"

/** A fresh, migrated in-memory directory per test. */
const Directory = AccountDirectory.layer.pipe(
  Layer.provideMerge(AuthDbMemory),
  Layer.provide(SecureRandom.layerWebCrypto)
)

const query = <A extends Record<string, unknown>>(text: string) => AuthDb.use(({ db }) => db.all<A>(sql.raw(text)))
const minutes = (n: number) => TestClock.adjust(Duration.minutes(n))

describe("global D1 migrations", () => {
  it.effect("create the cold/warm directory only: no tokens, no time zone, no learning data", () =>
    Effect.gen(function* () {
      const tables = yield* query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name"
      )
      expect(tables.map((t) => t.name)).toEqual(["learner_alarms", "learners", "tombstones"])
      const columns = yield* query<{ name: string }>("SELECT name FROM pragma_table_info('learners')")
      expect(columns.map((c) => c.name)).toEqual([
        "learner_id",
        "user_id",
        "jurisdiction",
        "status",
        "created_at",
        "delete_after"
      ])
      const indexes = yield* query<{ name: string; sql: string }>(
        "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name"
      )
      expect(indexes.map((i) => i.name)).toEqual(["learner_alarms_due", "learners_delete_after"])
      expect(indexes[1]?.sql).toContain("WHERE delete_after IS NOT NULL")
      const applied = yield* query<{ name: string }>("SELECT name FROM __drizzle_migrations")
      expect(applied.map((m) => m.name)).toEqual([expect.stringMatching(/^\d{14}_directory$/)])
    }).pipe(Effect.provide(Directory))
  )
})

describe("AccountDirectory", () => {
  it.effect("gives each user one learner, created on first sign-in", () =>
    Effect.gen(function* () {
      const dir = yield* AccountDirectory
      expect(yield* dir.findByUserId("user_1")).toEqual(Option.none())
      const first = yield* dir.ensureLearner({ userId: "user_1", jurisdiction: "e" })
      expect(first.learnerId).toMatch(/^lrn_[0-9a-f]{32}$/)
      expect(first).toMatchObject({ userId: "user_1", jurisdiction: "e", status: "active", deleteAfter: Option.none() })
      const again = yield* dir.ensureLearner({ userId: "user_1", jurisdiction: "g" })
      expect(again.learnerId).toBe(first.learnerId)
      expect(again.jurisdiction).toBe("e")
      expect(yield* dir.findByLearnerId(first.learnerId)).toEqual(Option.some(first))
      const other = yield* dir.ensureLearner({ userId: "user_2", jurisdiction: "g" })
      expect(other.learnerId).not.toBe(first.learnerId)
    }).pipe(Effect.provide(Directory))
  )

  it.effect("schedules a deletion with a grace period, lists it once due, and can undo it", () =>
    Effect.gen(function* () {
      const dir = yield* AccountDirectory
      const { learnerId } = yield* dir.ensureLearner({ userId: "user_1", jurisdiction: "g" })
      const scheduled = Option.getOrThrow(yield* dir.scheduleDeletion(learnerId, Duration.days(7)))
      expect(scheduled.status).toBe("deleting")
      expect(scheduled.deleteAfter.pipe(Option.map(DateTime.toEpochMillis))).toEqual(
        Option.some(Duration.toMillis(Duration.days(7)))
      )
      expect(yield* dir.listDueDeletions(10)).toEqual([])
      yield* TestClock.adjust(Duration.days(8))
      expect((yield* dir.listDueDeletions(10)).map((r) => r.learnerId)).toEqual([learnerId])

      const undone = Option.getOrThrow(yield* dir.undoDeletion(learnerId))
      expect(undone).toMatchObject({ status: "active", deleteAfter: Option.none() })
      expect(yield* dir.listDueDeletions(10)).toEqual([])
      expect(yield* dir.scheduleDeletion(LearnerId.make("lrn_unknown"))).toEqual(Option.none())
    }).pipe(Effect.provide(Directory))
  )

  it.effect("throttles alarm writes within 15 minutes of the stored time", () =>
    Effect.gen(function* () {
      const dir = yield* AccountDirectory
      const { jurisdiction, learnerId } = yield* dir.ensureLearner({ userId: "user_1", jurisdiction: "g" })
      const at = (m: number) => DateTime.makeUnsafe(Duration.toMillis(Duration.minutes(m)))
      const alarm = (m: number, reason: "review_due" | "outbox" = "review_due") =>
        dir.upsertAlarm({ learnerId, jurisdiction, nextAt: at(m), reason })

      expect(yield* alarm(60)).toBe(true)
      expect(yield* alarm(70)).toBe(false)
      expect(yield* alarm(50)).toBe(false)
      expect(yield* alarm(80)).toBe(true)
      expect(yield* alarm(80, "outbox")).toBe(true)

      expect(yield* dir.listDueAlarms(10)).toEqual([])
      yield* minutes(80)
      expect(yield* dir.listDueAlarms(10)).toEqual([{ learnerId, jurisdiction, nextAt: at(80), reason: "outbox" }])
      yield* dir.clearAlarm(learnerId)
      expect(yield* dir.listDueAlarms(10)).toEqual([])
    }).pipe(Effect.provide(Directory))
  )

  it.effect("lists due alarms earliest first, up to the limit", () =>
    Effect.gen(function* () {
      const dir = yield* AccountDirectory
      const ids: Array<LearnerId> = []
      for (const [user, m] of [
        ["a", 30],
        ["b", 10],
        ["c", 20]
      ] as const) {
        const { learnerId } = yield* dir.ensureLearner({ userId: user, jurisdiction: "g" })
        ids.push(learnerId)
        yield* dir.upsertAlarm({
          learnerId,
          jurisdiction: "g",
          nextAt: DateTime.makeUnsafe(m * 60_000),
          reason: "review_due"
        })
      }
      yield* minutes(25)
      expect((yield* dir.listDueAlarms(1)).map((a) => a.learnerId)).toEqual([ids[1]])
      expect((yield* dir.listDueAlarms(10)).map((a) => a.learnerId)).toEqual([ids[1], ids[2]])
    }).pipe(Effect.provide(Directory))
  )

  it.effect("records a tombstone atomically: learner and alarm go, the tombstone stays", () =>
    Effect.gen(function* () {
      const dir = yield* AccountDirectory
      const { jurisdiction, learnerId } = yield* dir.ensureLearner({ userId: "user_1", jurisdiction: "e" })
      yield* dir.upsertAlarm({ learnerId, jurisdiction, nextAt: DateTime.makeUnsafe(0), reason: "purge" })
      expect(yield* dir.isTombstoned(learnerId)).toBe(false)

      yield* dir.recordTombstone({ learnerId, jurisdiction, purgeAfter: Duration.days(35) })
      yield* dir.recordTombstone({ learnerId, jurisdiction, purgeAfter: Duration.days(35) })
      expect(yield* dir.isTombstoned(learnerId)).toBe(true)
      expect(yield* dir.findByUserId("user_1")).toEqual(Option.none())
      expect(yield* dir.listDueAlarms(10)).toEqual([])
      const rows = yield* query<{ jurisdiction: string; purge_after: number }>(
        "SELECT jurisdiction, purge_after FROM tombstones"
      )
      expect(rows).toEqual([{ jurisdiction: "e", purge_after: Duration.toMillis(Duration.days(35)) }])

      // The user can sign up again: a new learner, not the tombstoned one.
      const fresh = yield* dir.ensureLearner({ userId: "user_1", jurisdiction: "e" })
      expect(fresh.learnerId).not.toBe(learnerId)
    }).pipe(Effect.provide(Directory))
  )
})
