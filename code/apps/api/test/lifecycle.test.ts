import { describe, expect, it } from "@effect/vitest"
import { backgroundWorld, signUp } from "./support/background.ts"
import { DateTime, Duration, Effect, Option, Ref } from "effect"
import { AccountDirectory } from "@tutor/auth"
import { LearnerId } from "@tutor/domain"
import { TestClock } from "effect/testing"
import { revokeAllGrants } from "../src/background/deleteAccount.ts"
import { wakeDue } from "../src/background/sweep.ts"
import { deleteAccountWorkflow, TOMBSTONE_RETENTION } from "../src/workflows/deleteAccountWorkflow.ts"
import { inlineSteps, WorkflowSteps } from "../src/workflows/steps.ts"
import { billingOf, NO_BILLING, SEEDED_BILLING, seedBilling } from "./support/billing.ts"
import { seedShown, shownNames } from "./support/catalogue.ts"
import { test } from "../../../packages/domain/test/effectTest.ts"

const NOW = Date.UTC(2026, 11, 19, 3)
const later = (duration: Duration.Input) =>
  DateTime.makeUnsafe(NOW + Duration.toMillis(Duration.fromInputUnsafe(duration)))

/** What the fakes answer for what they revoke and close. */
const COUNTS = { grants: 2, sockets: 1 }

/** The deletion as the sweep runs it when no workflow will start: in one go, with no steps kept. */
const deleteInline = (learnerId: LearnerId) =>
  deleteAccountWorkflow({ learnerId }).pipe(
    Effect.provideService(WorkflowSteps, inlineSteps),
    Effect.map(({ outcome }) => outcome)
  )

describe("deleting an account inline", () => {
  const { layer, seen, broken } = backgroundWorld(COUNTS)

  it.effect("waits for the grace to run out, then revokes, wipes and tombstones, and logs no one's address", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const directory = yield* AccountDirectory
      expect(yield* deleteInline(LearnerId.make("lrn_00000000000000000000000000000000"))).toBe("gone")
      const learnerId = yield* signUp("user_grace")
      expect(yield* deleteInline(learnerId)).toBe("cancelled")
      yield* directory.scheduleDeletion(learnerId, Duration.days(7))
      expect(yield* deleteInline(learnerId)).toBe("not_due")
      expect(seen.calls).toEqual([])

      yield* directory.upsertAlarm({ learnerId, jurisdiction: "g", nextAt: later("1 day"), reason: "review_due" })
      yield* seedBilling(learnerId)
      yield* seedShown(learnerId)
      expect(yield* billingOf(learnerId)).toEqual(SEEDED_BILLING)
      expect(yield* shownNames).toEqual(["Ada"])
      yield* TestClock.adjust("7 days")
      expect(yield* deleteInline(learnerId)).toBe("deleted")
      // Their plan, their spend and their age answer go with them.
      expect(yield* billingOf(learnerId)).toEqual(NO_BILLING)
      // And no course shows them.
      expect(yield* shownNames).toEqual([])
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
      expect(yield* deleteInline(learnerId)).toBe("gone")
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
      expect((yield* Effect.exit(deleteInline(learnerId)))._tag).toBe("Failure")
      expect(Option.map(yield* directory.findByLearnerId(learnerId), (row) => row.status)).toEqual(
        Option.some("deleting")
      )
      yield* Ref.set(broken, [])
      expect(yield* deleteInline(learnerId)).toBe("deleted")
    }).pipe(Effect.provide(layer))
  )
})

describe("revoking an account's grants", () => {
  test("reads every page before revoking any", function* () {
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
})

describe("the hourly sweep", () => {
  it.effect("wakes lost alarms and writes back the next, and reports each failure", () => {
    const next = new Map<string, number | null>()
    const { layer, seen, broken } = backgroundWorld(COUNTS, (learnerId) => next.get(learnerId) ?? null)
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const directory = yield* AccountDirectory
      const rearmed = yield* signUp("user_a")
      const idle = yield* signUp("user_b")
      const unreachable = yield* signUp("user_c")
      const notYet = yield* signUp("user_e")
      const due = { jurisdiction: "g", nextAt: DateTime.makeUnsafe(NOW - 60_000), reason: "review_due" } as const
      for (const learnerId of [rearmed, idle, unreachable]) yield* directory.upsertAlarm({ learnerId, ...due })
      yield* directory.upsertAlarm({ ...due, learnerId: notYet, nextAt: later("2 hours") })
      next.set(rearmed, NOW + Duration.toMillis(Duration.days(1)))
      yield* Ref.set(broken, [unreachable])

      expect(yield* wakeDue()).toEqual({ woken: 2, failed: 1 })
      expect(seen.calls.filter((c) => c.startsWith("wake")).toSorted()).toEqual(
        [`wake ${rearmed}`, `wake ${idle}`, `wake ${unreachable}`].toSorted()
      )
      expect((yield* directory.listDueAlarms(10)).map((a) => a.learnerId)).toEqual([unreachable])
      yield* TestClock.adjust("1 day")
      expect((yield* directory.listDueAlarms(10)).map((a) => a.learnerId).toSorted()).toEqual(
        [rearmed, unreachable, notYet].toSorted()
      )

      const failure = seen.lines.map((line) => JSON.parse(line)).find((line) => line.event === "failure")
      expect(failure).toMatchObject({ kind: "sweep_wake", learnerId: unreachable, level: "error" })
      expect(seen.points).toEqual([{ indexes: ["sweep_wake"], blobs: ["sweep_wake"], doubles: [1] }])
    }).pipe(Effect.provide(layer))
  })

  it.effect("takes on no more than its batch at a time", () => {
    const { layer, seen } = backgroundWorld(COUNTS)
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
      expect(yield* wakeDue({ batch: 2, concurrency: 1 })).toEqual({ woken: 2, failed: 0 })
      expect(seen.calls).toHaveLength(2)
      expect(yield* wakeDue({ batch: 2, concurrency: 1 })).toEqual({ woken: 1, failed: 0 })
    }).pipe(Effect.provide(layer))
  })
})
