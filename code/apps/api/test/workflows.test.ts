import { describe, expect, it } from "@effect/vitest"
import { Console, Duration, Effect, Exit, Layer, Option, Ref } from "effect"
import { Digest } from "effect/crypto"
import { TestClock } from "effect/testing"
import { AccountDirectory } from "@tutor/auth"
import { CorpusSearch, SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseId, LearnerId, SkillId } from "@tutor/domain"
import { accountClient, type AccountClient } from "@tutor/learner-store/ports"
import type { WireResult } from "@tutor/learner-store/rpc"
import { AccountAccess, LearnerAccounts } from "../src/background/deleteAccount.ts"
import { FailureCounter, type FailurePoint } from "../src/errorReporter.ts"
import { catalogueOver, directoryOver } from "../src/services.ts"
import { signInRecordsOver } from "../src/workflows/bindings.ts"
import { corpusIngestWorkflow, type CorpusIngestParams, SourceUploads } from "../src/workflows/corpusIngestWorkflow.ts"
import { deleteAccountWorkflow, deletionInstanceId, SignInRecords } from "../src/workflows/deleteAccountWorkflow.ts"
import { onCron, scheduledSweep, SWEEP_CRON } from "../src/workflows/scheduled.ts"
import { memorySteps, StepJournal, WorkflowSteps } from "../src/workflows/steps.ts"
import { BillingMemory, billingOf, NO_BILLING, SEEDED_BILLING, seedBilling } from "./support/billing.ts"
import { catalogueD1, CryptoTest, directoryD1 } from "./support/harness.ts"

const NOW = Date.UTC(2026, 11, 20, 3)

/** What the fakes saw: calls to objects, access revoked, sign-in records forgotten, log lines and failure points. */
interface Seen {
  readonly calls: Array<string>
  readonly revoked: Array<string>
  readonly forgotten: Array<string>
  readonly lines: Array<string>
  readonly points: Array<FailurePoint>
}

/** The steps' names and what became of each, in order, across every run so far. */
const journal = Effect.flatMap(StepJournal, Ref.get).pipe(
  Effect.map((records) => records.map(({ name, outcome }) => `${outcome} ${name}`))
)

/** The directory on a fake D1, learners' objects that wipe on request (or fail, if broken), and fake access. */
const accounts = () => {
  const seen: Seen = { calls: [], revoked: [], forgotten: [], lines: [], points: [] }
  const broken = Ref.makeUnsafe<ReadonlyArray<string>>([])
  const recording: Console.Console = {
    ...globalThis.console,
    info: (...args) => void seen.lines.push(args.join(" ")),
    error: (...args) => void seen.lines.push(args.join(" "))
  }
  const objects = LearnerAccounts.of({
    object: ({ learnerId }): AccountClient<never> =>
      accountClient((method) =>
        Effect.gen(function* () {
          seen.calls.push(`${method} ${learnerId}`)
          if ((yield* Ref.get(broken)).includes(learnerId)) return yield* Effect.die(`${learnerId} is unreachable`)
          const value = method === "wipeAll" ? { tables: 14, sockets: 2 } : null
          return { _tag: "Success", value } satisfies WireResult
        })
      )
  })
  const layer = Layer.mergeAll(
    directoryOver(directoryD1().d1),
    Layer.succeed(LearnerAccounts, objects),
    Layer.succeed(AccountAccess, {
      revokeGrants: (userId) => Effect.sync(() => (seen.revoked.push(`grants ${userId}`), 3)),
      endSessions: (userId) => Effect.sync(() => (seen.revoked.push(`sessions ${userId}`), 1))
    }),
    Layer.succeed(SignInRecords, { forget: (userId) => Effect.sync(() => (seen.forgotten.push(userId), 4)) }),
    Layer.succeed(FailureCounter, { writeDataPoint: (point) => void seen.points.push(point) }),
    Layer.succeed(Console.Console, recording),
    BillingMemory
  ).pipe(Layer.provideMerge(CryptoTest))
  return { seen, broken, layer }
}

/** A learner who asked to go, with the grace already over. */
const dueLearner = (userId: string) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(NOW)
    const directory = yield* AccountDirectory
    const { learnerId } = yield* directory.ensureLearner({ userId, jurisdiction: "g" })
    yield* directory.scheduleDeletion(learnerId, Duration.days(7))
    yield* TestClock.adjust("7 days")
    return learnerId
  })

const STEPS = [
  "verify grace elapsed",
  "revoke grants and sessions",
  "wipe learner object",
  "forget directory entry",
  "write audit event"
]

describe("the account deletion workflow", () => {
  it.effect("runs its five steps once the grace is over, and an instance after it finds no one", () => {
    const { layer, seen } = accounts()
    return Effect.gen(function* () {
      const learnerId = yield* dueLearner("user_ada")
      yield* seedBilling(learnerId)
      const report = yield* deleteAccountWorkflow({ learnerId })
      expect(report).toEqual({
        outcome: "deleted",
        learnerId,
        grantsRevoked: 3,
        sessionsEnded: 1,
        tablesWiped: 14,
        socketsClosed: 2,
        signInRecords: 4
      })
      expect(yield* journal).toEqual(STEPS.map((name) => `ran ${name}`))
      expect(seen.revoked).toEqual(["grants user_ada", "sessions user_ada"])
      expect(seen.forgotten).toEqual(["user_ada"])
      const directory = yield* AccountDirectory
      expect(yield* directory.findByLearnerId(learnerId)).toEqual(Option.none())
      expect(yield* directory.isTombstoned(learnerId)).toBe(true)
      // Billing keeps nothing of them: no plan, no spend, no age answer.
      expect(yield* billingOf(learnerId)).toEqual(NO_BILLING)

      const audit = JSON.parse(seen.lines.at(-1) ?? "{}")
      expect(audit).toMatchObject({ event: "account_deleted", learnerId, grantsRevoked: 3, tablesWiped: 14 })
      expect(seen.lines.join("\n")).not.toMatch(/user_ada|@/)

      // A second instance, on steps of its own, stops at the first: the learner is gone.
      const again = yield* deleteAccountWorkflow({ learnerId }).pipe(Effect.provide(Layer.fresh(memorySteps)))
      expect(again.outcome).toBe("gone")
      expect(seen.calls).toEqual([`wipeAll ${learnerId}`])
    }).pipe(Effect.provide(Layer.mergeAll(memorySteps, layer)))
  })

  it.effect(
    "resumes where it stopped: the failed step runs again, the ones before it answer from what was kept",
    () => {
      const { layer, seen, broken } = accounts()
      return Effect.gen(function* () {
        const learnerId = yield* dueLearner("user_bob")
        yield* seedBilling(learnerId)
        yield* Ref.set(broken, [learnerId])
        expect(Exit.isFailure(yield* Effect.exit(deleteAccountWorkflow({ learnerId })))).toBe(true)
        // Stopped before the directory let go, so billing is still there for the resumed run to forget.
        expect(yield* billingOf(learnerId)).toEqual(SEEDED_BILLING)
        expect(yield* journal).toEqual([
          "ran verify grace elapsed",
          "ran revoke grants and sessions",
          "failed wipe learner object"
        ])

        yield* Ref.set(broken, [])
        const report = yield* deleteAccountWorkflow({ learnerId })
        expect(report.outcome).toBe("deleted")
        expect((yield* journal).slice(3)).toEqual([
          "kept verify grace elapsed",
          "kept revoke grants and sessions",
          "ran wipe learner object",
          "ran forget directory entry",
          "ran write audit event"
        ])
        expect(yield* billingOf(learnerId)).toEqual(NO_BILLING)
        // Grants were revoked once: the resumed run took the first run's answer.
        expect(seen.revoked).toEqual(["grants user_bob", "sessions user_bob"])
      }).pipe(Effect.provide(Layer.mergeAll(memorySteps, layer)))
    }
  )

  it.effect("stops at the first step for a learner who undid it or isn't due, and touches nothing", () => {
    const { layer, seen } = accounts()
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW)
      const directory = yield* AccountDirectory
      const { learnerId } = yield* directory.ensureLearner({ userId: "user_cy", jurisdiction: "g" })
      expect((yield* deleteAccountWorkflow({ learnerId }).pipe(Effect.provide(memorySteps))).outcome).toBe("cancelled")
      yield* directory.scheduleDeletion(learnerId, Duration.days(7))
      expect((yield* deleteAccountWorkflow({ learnerId }).pipe(Effect.provide(memorySteps))).outcome).toBe("not_due")
      expect(seen.calls).toEqual([])
      expect(seen.revoked).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it("names one instance per learner per hour", () => {
    const learnerId = LearnerId.make("lrn_00000000000000000000000000000001")
    expect(deletionInstanceId(learnerId, NOW)).toBe(deletionInstanceId(learnerId, NOW + 59 * 60_000))
    expect(deletionInstanceId(learnerId, NOW)).not.toBe(deletionInstanceId(learnerId, NOW + 3_600_000))
  })
})

describe("the hourly sweep", () => {
  it.effect("hands each due deletion to the workflow and logs one line of counts", () => {
    const { layer, seen } = accounts()
    return Effect.gen(function* () {
      const first = yield* dueLearner("user_a")
      const second = yield* dueLearner("user_b")
      const started: Array<string> = []
      const report = yield* scheduledSweep({ cron: SWEEP_CRON, scheduledTime: NOW }, (learnerId) =>
        Effect.sync(() => void started.push(learnerId))
      )
      expect(started.toSorted()).toEqual([first, second].toSorted())
      expect(report).toEqual({ woken: 0, deletionsStarted: 2, deletedInline: 0, failed: 0 })
      expect(JSON.parse(seen.lines.at(-1) ?? "{}")).toMatchObject({
        event: "cron_sweep",
        cron: SWEEP_CRON,
        deletionsStarted: 2
      })
      // Nothing was deleted here: the workflow does that.
      expect(seen.calls).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("deletes inline when the workflow won't start, and reports that it didn't", () => {
    const { layer, seen } = accounts()
    return Effect.gen(function* () {
      const learnerId = yield* dueLearner("user_c")
      yield* onCron({ cron: SWEEP_CRON, scheduledTime: NOW }, () => Effect.die(new Error("workflows are down")))
      expect(seen.calls).toEqual([`wipeAll ${learnerId}`])
      expect(seen.points.map((point) => point.blobs?.[0])).toEqual(["deletion_workflow"])
      expect(JSON.parse(seen.lines.at(-1) ?? "{}")).toMatchObject({ deletedInline: 1, deletionsStarted: 0 })
      expect(seen.lines.join("\n")).not.toMatch(/user_c/)
    }).pipe(Effect.provide(layer))
  })
})

describe("sign-in records", () => {
  it.effect("are nothing to forget on a database Better Auth never migrated", () =>
    Effect.gen(function* () {
      const records = yield* SignInRecords
      expect(yield* records.forget("user_nobody")).toBe(0)
    }).pipe(Effect.provide(signInRecordsOver(directoryD1().d1)))
  )
})

const ada = LearnerId.make("lrn_ada")
const bob = LearnerId.make("lrn_bob")
const ethics = CourseId.make("ethics")
const MENO =
  "[80a] Meno: Socrates, before I met you I was told that you yourself are perplexed. [80b] And now you are bewitching me with your spells. [80c] Socrates: You are a rascal, Meno."

/** The catalogue on a fake D1 with its own migrations, and uploads in a map that can be changed under the workflow. */
const catalogue = () => {
  const uploads = new Map<string, Uint8Array>()
  const removed: Array<string> = []
  const layer = Layer.mergeAll(
    catalogueOver(catalogueD1().d1),
    Layer.succeed(SourceUploads, {
      write: (key, text) => Effect.sync(() => void uploads.set(key, text)),
      read: (key) => Effect.sync(() => Option.fromUndefinedOr(uploads.get(key))),
      remove: (key) => Effect.sync(() => void (uploads.delete(key), removed.push(key)))
    })
  ).pipe(Layer.provideMerge(Digest.layerWebCrypto))
  const put = (key: string, text: string | Uint8Array) =>
    uploads.set(key, typeof text === "string" ? new TextEncoder().encode(text) : text)
  return { layer, put, removed }
}

const params = (over: Partial<CorpusIngestParams> = {}): CorpusIngestParams => ({
  courseId: ethics,
  owner: ada,
  title: "Meno",
  edition: "Jowett",
  translator: "Benjamin Jowett",
  licence: "Public domain",
  referenceScheme: "stephanus",
  uploadKey: "uploads/meno.txt",
  originalKey: null,
  ...over
})

const ownCourse = (courseId = ethics, owner = ada) =>
  Effect.flatMap(CourseStore, (store) =>
    store.createSharedCourse({
      courseId,
      owner,
      title: "Ethics",
      description: "On living well.",
      skills: [{ id: SkillId.make("virtue"), name: "Define virtue", prerequisites: [] }]
    })
  )

describe("the corpus ingest workflow", () => {
  it.effect("takes an upload in: decoded, split, stored, indexed and ready, with the upload removed", () => {
    const { layer, put, removed } = catalogue()
    return Effect.gen(function* () {
      yield* ownCourse()
      put("uploads/meno.txt", MENO)
      const report = yield* corpusIngestWorkflow(params())
      expect(report).toMatchObject({ outcome: "ready", refusal: null, passages: 3, characters: MENO.length })
      expect(yield* journal).toEqual([
        "ran fetch and decode upload",
        "ran split passages",
        "ran validate hash and store chunks",
        "ran check index",
        "ran settle course source"
      ])
      expect(removed).toEqual(["uploads/meno.txt"])
      const sourceId = SourceId.make(report.sourceId ?? "")
      const hits = yield* CorpusSearch.use((search) =>
        search.search({ courseId: ethics, query: "bewitching spells", limit: 3, sourceIds: [sourceId] })
      )
      expect(hits.map((hit) => hit.ref)).toEqual(["80b"])
      const sources = yield* CourseStore.use((store) => store.listSources({ courseId: ethics, viewer: ada }))
      expect(sources.map(({ status, title }) => ({ status, title }))).toEqual([{ status: "ready", title: "Meno" }])
    }).pipe(Effect.provide(Layer.mergeAll(memorySteps, layer)))
  })

  it.effect("stores a text once: the same upload to another course reuses what is there", () => {
    const { layer, put } = catalogue()
    return Effect.gen(function* () {
      const logic = CourseId.make("logic")
      yield* ownCourse()
      yield* ownCourse(logic)
      put("uploads/meno.txt", MENO)
      expect((yield* corpusIngestWorkflow(params()).pipe(Effect.provide(memorySteps))).outcome).toBe("ready")
      put("uploads/meno-again.txt", MENO)
      const again = yield* corpusIngestWorkflow(params({ courseId: logic, uploadKey: "uploads/meno-again.txt" })).pipe(
        Effect.provide(memorySteps)
      )
      expect(again).toMatchObject({ outcome: "reused", passages: 3 })
    }).pipe(Effect.provide(layer))
  })

  it.effect("refuses what can't be taken in, and leaves the course as it was", () => {
    const { layer, put, removed } = catalogue()
    const run = (over: Partial<CorpusIngestParams>) =>
      Effect.map(corpusIngestWorkflow(params(over)).pipe(Effect.provide(memorySteps)), (report) => report.refusal)
    return Effect.gen(function* () {
      yield* ownCourse()
      // Bob's course is shared by link, so Ada can see it but not add to it. A private one would be unknown to her.
      yield* ownCourse(CourseId.make("bobs"), bob)
      yield* CourseStore.use((store) =>
        store.publishCourse({
          courseId: CourseId.make("bobs"),
          owner: bob,
          visibility: "link",
          rightsConfirmed: true,
          summary: ""
        })
      )
      put("uploads/latin1.txt", new Uint8Array([0x5b, 0x38, 0x30, 0x61, 0x5d, 0x20, 0xe9, 0xff]))
      put("uploads/plain.txt", "No references anywhere in this text.")
      put("uploads/meno.txt", MENO)
      expect(yield* run({ uploadKey: "uploads/nothing.txt" })).toBe("missing")
      expect(yield* run({ uploadKey: "uploads/latin1.txt" })).toBe("not_utf8")
      expect(yield* run({ uploadKey: "uploads/plain.txt" })).toBe("no_references")
      expect(yield* run({ courseId: CourseId.make("bobs") })).toBe("not_owner")
      expect(yield* run({ courseId: CourseId.make("nowhere") })).toBe("unknown_course")
      expect(yield* run({ originalKey: "uploads/plain.txt" })).toBe("no_original_references")
      expect(yield* CourseStore.use((store) => store.listSources({ courseId: ethics, viewer: ada }))).toEqual([])
      expect(removed).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("refuses an upload replaced after it was read, rather than store half of each", () => {
    const { layer, put } = catalogue()
    return Effect.gen(function* () {
      yield* ownCourse()
      put("uploads/meno.txt", MENO)
      const steps = yield* WorkflowSteps
      // The upload changes once the first step has read it.
      const swapping = WorkflowSteps.of({
        ...steps,
        run: (name, effect, options) =>
          Effect.tap(steps.run(name, effect, options), () =>
            Effect.sync(() => {
              if (name === "fetch and decode upload") put("uploads/meno.txt", `${MENO} [80d] More.`)
            })
          )
      })
      const report = yield* corpusIngestWorkflow(params()).pipe(Effect.provideService(WorkflowSteps, swapping))
      expect(report.refusal).toBe("changed")
    }).pipe(Effect.provide(Layer.mergeAll(memorySteps, layer)))
  })

  it.effect("resumes after the index wasn't ready: the text is stored once, and checked again", () => {
    const { layer, put } = catalogue()
    return Effect.gen(function* () {
      yield* ownCourse()
      put("uploads/meno.txt", MENO)
      const search = yield* CorpusSearch
      const misses = yield* Ref.make(1)
      const flaky = CorpusSearch.of({
        ...search,
        search: (request) =>
          Effect.flatMap(
            Ref.getAndUpdate(misses, (n) => n - 1),
            (left) => (left > 0 ? Effect.succeed([]) : search.search(request))
          )
      })
      const first = yield* Effect.exit(corpusIngestWorkflow(params()).pipe(Effect.provideService(CorpusSearch, flaky)))
      expect(Exit.isFailure(first)).toBe(true)
      const report = yield* corpusIngestWorkflow(params()).pipe(Effect.provideService(CorpusSearch, flaky))
      expect(report.outcome).toBe("ready")
      expect((yield* journal).filter((line) => !line.startsWith("ran"))).toEqual([
        "failed check index",
        "kept fetch and decode upload",
        "kept split passages",
        "kept validate hash and store chunks"
      ])
    }).pipe(Effect.provide(Layer.mergeAll(memorySteps, layer)))
  })
})
