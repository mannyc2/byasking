import { describe, expect, it } from "@effect/vitest"
import { Console, DateTime, Duration, Effect, Layer, Option, Ref } from "effect"
import * as D1Client from "@effect/sql-d1/D1Client"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import { LearnerId } from "@tutor/domain"
import { accountClient, type AccountClient } from "@tutor/learner-store/ports"
import type { WireResult } from "@tutor/learner-store/rpc"
import { TestClock } from "effect/testing"
import {
  AccountAccess,
  LearnerAccounts,
  revokeAllGrants,
  runAccountDeletion,
  TOMBSTONE_RETENTION
} from "../src/background/deleteAccount.ts"
import { runSweep } from "../src/background/sweep.ts"
import { FailureCounter, type FailurePoint } from "../src/errorReporter.ts"
import { BillingMemory, billingOf, NO_BILLING, SEEDED_BILLING, seedBilling } from "./support/billing.ts"
import { CryptoTest, directoryD1 } from "./support/harness.ts"

const NOW = Date.UTC(2026, 11, 19, 3)
const later = (duration: Duration.Input) =>
  DateTime.makeUnsafe(NOW + Duration.toMillis(Duration.fromInputUnsafe(duration)))

/** What the fakes saw: calls to objects by learner, access revoked by user, log lines and failure points. */
interface Seen {
  readonly calls: Array<string>
  readonly revoked: Array<string>
  readonly lines: Array<string>
  readonly points: Array<FailurePoint>
}

/**
 * Learners' objects that answer `wake` with the next alarm `nextOf` gives, and fail for anyone in `broken`. The fake
 * speaks the wire the real stub does, so the account client in between is the real one.
 */
const fakeObjects = (
  seen: Seen,
  nextOf: (learnerId: LearnerId) => number | null,
  broken: Ref.Ref<ReadonlyArray<string>>
) =>
  LearnerAccounts.of({
    object: ({ learnerId }): AccountClient<never> =>
      accountClient((method, _wire) =>
        Effect.gen(function* () {
          seen.calls.push(`${method} ${learnerId}`)
          if ((yield* Ref.get(broken)).includes(learnerId)) return yield* Effect.die(`${learnerId} is unreachable`)
          const value =
            method === "wipeAll" ? { tables: 14, sockets: 1 } : method === "wake" ? wakeAnswer(nextOf(learnerId)) : null
          return { _tag: "Success", value } satisfies WireResult
        })
      )
  })
const wakeAnswer = (at: number | null) => (at === null ? null : { at, reason: "review_due" })

const world = (nextOf: (learnerId: LearnerId) => number | null = () => null) => {
  const seen: Seen = { calls: [], revoked: [], lines: [], points: [] }
  const broken = Ref.makeUnsafe<ReadonlyArray<string>>([])
  const { d1 } = directoryD1()
  const recording: Console.Console = {
    ...globalThis.console,
    info: (...args) => void seen.lines.push(args.join(" ")),
    error: (...args) => void seen.lines.push(args.join(" "))
  }
  const layer = Layer.mergeAll(
    AccountDirectory.layer.pipe(Layer.provide(AuthDb.layer), Layer.provide(D1Client.layer({ db: d1 }))),
    Layer.succeed(LearnerAccounts, fakeObjects(seen, nextOf, broken)),
    Layer.succeed(AccountAccess, {
      revokeGrants: (userId) => Effect.sync(() => (seen.revoked.push(`grants ${userId}`), 2)),
      endSessions: (userId) => Effect.sync(() => (seen.revoked.push(`sessions ${userId}`), 1))
    }),
    Layer.succeed(FailureCounter, { writeDataPoint: (point) => void seen.points.push(point) }),
    Layer.succeed(Console.Console, recording),
    BillingMemory
  ).pipe(Layer.provideMerge(CryptoTest))
  return { seen, broken, layer }
}

const signUp = (userId: string) =>
  Effect.map(
    Effect.flatMap(AccountDirectory, (d) => d.ensureLearner({ userId, jurisdiction: "g" })),
    (row) => row.learnerId
  )

describe("deleting an account", () => {
  const { layer, seen, broken } = world()

  it.effect("waits for the grace to run out, then revokes, wipes and tombstones, and logs no one's address", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const directory = yield* AccountDirectory
      expect(yield* runAccountDeletion(LearnerId.make("lrn_00000000000000000000000000000000"))).toBe("gone")
      const learnerId = yield* signUp("user_grace")
      expect(yield* runAccountDeletion(learnerId)).toBe("cancelled")
      yield* directory.scheduleDeletion(learnerId, Duration.days(7))
      expect(yield* runAccountDeletion(learnerId)).toBe("not_due")
      expect(seen.calls).toEqual([])

      yield* directory.upsertAlarm({ learnerId, jurisdiction: "g", nextAt: later("1 day"), reason: "review_due" })
      yield* seedBilling(learnerId)
      expect(yield* billingOf(learnerId)).toEqual(SEEDED_BILLING)
      yield* TestClock.adjust("7 days")
      expect(yield* runAccountDeletion(learnerId)).toBe("deleted")
      // Their plan, their spend and their age answer go with them.
      expect(yield* billingOf(learnerId)).toEqual(NO_BILLING)
      expect(seen.revoked).toEqual(["grants user_grace", "sessions user_grace"])
      expect(seen.calls).toEqual([`wipeAll ${learnerId}`])
      expect(yield* directory.findByLearnerId(learnerId)).toEqual(Option.none())
      expect(yield* directory.isTombstoned(learnerId)).toBe(true)
      expect(yield* directory.listDueAlarms(10)).toEqual([])

      const audit = JSON.parse(seen.lines.at(-1) ?? "{}")
      expect(audit).toEqual({
        level: "info",
        event: "account_deleted",
        learnerId,
        jurisdiction: "g",
        grantsRevoked: 2,
        sessionsEnded: 1,
        tablesWiped: 14,
        socketsClosed: 1
      })
      expect(seen.lines.join("\n")).not.toMatch(/user_grace|@/)
      // Again changes nothing: the learner is gone.
      expect(yield* runAccountDeletion(learnerId)).toBe("gone")
      expect(seen.calls).toHaveLength(1)
      expect(Duration.toDays(TOMBSTONE_RETENTION)).toBeGreaterThan(30)
    }).pipe(Effect.provide(layer))
  )

  it.effect("left halfway, is finished by the next run", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const directory = yield* AccountDirectory
      const learnerId = yield* signUp("user_halfway")
      yield* directory.scheduleDeletion(learnerId, Duration.zero)
      yield* Ref.set(broken, [learnerId])
      expect((yield* Effect.exit(runAccountDeletion(learnerId)))._tag).toBe("Failure")
      expect(Option.map(yield* directory.findByLearnerId(learnerId), (row) => row.status)).toEqual(
        Option.some("deleting")
      )
      yield* Ref.set(broken, [])
      expect(yield* runAccountDeletion(learnerId)).toBe("deleted")
    }).pipe(Effect.provide(layer))
  )
})

describe("revoking an account's grants", () => {
  it.effect("reads every page before revoking any", () =>
    Effect.gen(function* () {
      const grants = ["g1", "g2", "g3"]
      const revoked: Array<string> = []
      const grant = (id: string) => ({ id, clientId: "c", userId: "u", scope: [], metadata: {}, createdAt: 0 })
      const count = yield* revokeAllGrants(
        {
          listUserGrants: (_userId, options) =>
            Promise.resolve(
              options?.cursor === undefined
                ? { items: grants.slice(0, 2).map(grant), cursor: "page2" }
                : { items: grants.slice(2).map(grant) }
            ),
          revokeGrant: (id, userId) => Promise.resolve(void revoked.push(`${id} ${userId}`))
        },
        "user_ada"
      )
      expect(count).toBe(3)
      expect(revoked).toEqual(["g1 user_ada", "g2 user_ada", "g3 user_ada"])
    })
  )
})

describe("the hourly sweep", () => {
  it.effect("wakes lost alarms and writes back the next, deletes what is due, and reports each failure", () => {
    const next = new Map<string, number | null>()
    const { layer, seen, broken } = world((learnerId) => next.get(learnerId) ?? null)
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const directory = yield* AccountDirectory
      const rearmed = yield* signUp("user_a")
      const idle = yield* signUp("user_b")
      const unreachable = yield* signUp("user_c")
      const leaving = yield* signUp("user_d")
      const notYet = yield* signUp("user_e")
      const due = { jurisdiction: "g", nextAt: DateTime.makeUnsafe(NOW - 60_000), reason: "review_due" } as const
      for (const learnerId of [rearmed, idle, unreachable]) yield* directory.upsertAlarm({ learnerId, ...due })
      yield* directory.upsertAlarm({ ...due, learnerId: notYet, nextAt: later("2 hours") })
      next.set(rearmed, NOW + Duration.toMillis(Duration.days(1)))
      yield* Ref.set(broken, [unreachable])
      yield* directory.scheduleDeletion(leaving, Duration.zero)

      expect(yield* runSweep()).toEqual({ woken: 2, deleted: 1, failed: 1 })
      expect(seen.calls.filter((c) => c.startsWith("wake")).toSorted()).toEqual(
        [`wake ${rearmed}`, `wake ${idle}`, `wake ${unreachable}`].toSorted()
      )
      expect((yield* directory.listDueAlarms(10)).map((a) => a.learnerId)).toEqual([unreachable])
      yield* TestClock.adjust("1 day")
      expect((yield* directory.listDueAlarms(10)).map((a) => a.learnerId).toSorted()).toEqual(
        [rearmed, unreachable, notYet].toSorted()
      )
      expect(yield* directory.isTombstoned(leaving)).toBe(true)

      const failure = seen.lines.map((line) => JSON.parse(line)).find((line) => line.event === "failure")
      expect(failure).toMatchObject({ kind: "sweep_wake", learnerId: unreachable, level: "error" })
      expect(seen.points).toEqual([{ indexes: ["sweep_wake"], blobs: ["sweep_wake"], doubles: [1] }])
    }).pipe(Effect.provide(layer))
  })

  it.effect("takes on no more than its batch at a time", () => {
    const { layer, seen } = world()
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const directory = yield* AccountDirectory
      const learners = yield* Effect.forEach(["user_1", "user_2", "user_3"], signUp)
      for (const learnerId of learners) {
        yield* directory.upsertAlarm({
          learnerId,
          jurisdiction: "g",
          nextAt: DateTime.makeUnsafe(NOW - 1),
          reason: "outbox"
        })
      }
      expect(yield* runSweep({ batch: 2, concurrency: 1 })).toEqual({ woken: 2, deleted: 0, failed: 0 })
      expect(seen.calls).toHaveLength(2)
      expect(yield* runSweep({ batch: 2, concurrency: 1 })).toEqual({ woken: 1, deleted: 0, failed: 0 })
    }).pipe(Effect.provide(layer))
  })
})
