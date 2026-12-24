import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Digest } from "effect/crypto"
import { TestClock } from "effect/testing"
import { CreateCourse, LearnerStore, LearnerStoreLive } from "@tutor/core"
import { defaultAppearance, SettingsStore } from "@tutor/core/capabilities/settings"
import { ShowBeat } from "@tutor/core/capabilities/stage"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { StageStore, SubmitAnswer } from "@tutor/core/ports/StageStore"
import { Level } from "@tutor/domain"
import { MemoryDiagrams } from "../../core/test/memoryDiagrams.ts"
import { MemoryStage } from "../../core/test/memoryStage.ts"
import { MemoryTx } from "../../core/test/memoryStore.ts"
import { course, newCourse, principal, proofs, tables, uuid } from "../../core/test/world.ts"
import { canonicalJson } from "../src/canonicalJson.ts"
import { BillingRepo } from "../src/db/repo.ts"
import {
  EXPORT_SCHEMA_VERSION,
  ExportBundler,
  ExportSections,
  verifyExport,
  withoutSecrets
} from "../src/exportBundle.ts"
import { noByoKey, SpendGovernance } from "../src/governance.ts"
import { at, governed, NOON, subscribe, subscription } from "./support/world.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const caller = principal(["tutor:read", "tutor:write", "tutor:manage"])
const { learnerId } = caller
const PASTED = "sk-ant-api03-0123456789abcdefghij"

const preferences = {
  name: null,
  timeZone: "Europe/Paris",
  nudgesEnabled: true,
  nudgeTime: "08:30",
  appearance: defaultAppearance
}
const Settings = Layer.succeed(SettingsStore, {
  get: Effect.succeed(preferences),
  update: () => Effect.succeed(preferences)
})
const Learner = Layer.merge(LearnerStoreLive, MemoryDiagrams).pipe(Layer.provide(MemoryTx(caller)))
const Export = ExportBundler.layer.pipe(
  Layer.provideMerge(governed(1_000_000)),
  Layer.provideMerge(Digest.layerWebCrypto)
)

const beat = {
  skillId: "tables",
  scene: {
    _tag: "ArgumentMap",
    label: "AND",
    layout: "chain",
    premises: [{ id: "p", text: "AND needs both", madeBy: "source" }],
    conclusion: { id: "c", text: "So it is false", madeBy: "source" }
  },
  captions: [{ text: "Look at AND." }],
  ask: { _tag: "Words", says: { text: "What is true AND false?" } }
}

/** A learner with a course, a session, two graded answers, two beats answered on the stage, a steer, a diagram and a paid plan. */
const taught = Effect.gen(function* () {
  yield* TestClock.setTime(NOON * 1000)
  const store = yield* LearnerStore
  yield* store.createCourse(yield* Schema.decodeEffect(CreateCourse)(newCourse))
  const { sessionId } = yield* store.startSession({ eventId: uuid(2), courseId: course })
  for (const n of [3, 4]) {
    yield* store.recordCheck(
      {
        eventId: uuid(n),
        sessionId,
        skillId: tables,
        kind: "practice",
        outcome: "correct",
        prompted: false,
        hintCount: 0,
        targetLevel: Level.make(1),
        misconceptions: [],
        resolvedMisconceptions: []
      },
      { outcome: "correct", grader: { _tag: "Agent" } }
    )
  }
  const diagrams = yield* DiagramStore
  yield* diagrams.show({
    eventId: uuid(5),
    sessionId,
    courseId: course,
    skillId: tables,
    body: { version: 3, type: "flowchart", title: "AND", model: { nodes: [] }, outline: [] }
  })
  const stage = MemoryStage([{ sessionId, courseId: course, skills: [tables, proofs] }])
  const services = yield* Layer.build(Layer.merge(stage, Settings))
  yield* Effect.gen(function* () {
    const stages = yield* StageStore
    const answered = Effect.fnUntraced(function* (n: number, title: string, text: string) {
      const shown = { ...beat, eventId: uuid(n), title, sessionId }
      const { beatId } = yield* stages.showBeat(yield* Schema.decodeUnknownEffect(ShowBeat)(shown))
      const answer = { eventId: uuid(n + 1), sessionId, beatId, text }
      yield* stages.submitAnswer(yield* Schema.decodeEffect(SubmitAnswer)(answer))
    })
    yield* answered(10, "AND", `False. My key is ${PASTED}`)
    yield* answered(12, "OR", "True.")
    yield* stages.steerSession({ sessionId, signal: "harder" })
  }).pipe(Effect.provide(services))
  yield* subscribe(subscription("active", { learnerId }))
  yield* SpendGovernance.use((governance) =>
    governance.record({
      learnerId,
      payer: "platform",
      source: "chat",
      model: "claude-haiku-5-5",
      tokens: { input: 1000, output: 200 }
    })
  )
  yield* BillingRepo.use((repo) =>
    repo.saveAttestation(learnerId, {
      decision: { _tag: "Allowed", countryCode: "FR", consentAge: 15 },
      decidedAt: at(NOON)
    })
  )
  return {
    exportNow: ExportBundler.use((bundler) => bundler.export(learnerId, noByoKey)).pipe(Effect.provide(services))
  }
})

const decodeSections = Schema.decodeUnknownEffect(Schema.toCodecJson(ExportSections))

const test = testOver(Layer.merge(Export, Learner))

describe("ExportBundler", () => {
  test("holds every section the learner has data in", function* () {
    const { bundle } = yield* (yield* taught).exportNow
    expect(bundle.schemaVersion).toBe(EXPORT_SCHEMA_VERSION)
    expect(bundle.exportedAt).toBe(DateTime.formatIso(at(NOON)))
    const sections = yield* decodeSections(bundle.sections)
    expect(sections.learnerId).toBe(learnerId)
    expect(sections.events.map(({ event }) => event._tag)).toEqual(
      expect.arrayContaining(["Enrolled", "SessionStarted", "CheckRecorded", "DiagramShown"])
    )
    expect(sections.courses.map(({ courseId }) => courseId)).toEqual([course])
    expect(sections.skillStates.map(({ skillId }) => skillId).sort()).toEqual([proofs, tables])
    expect(sections.preferences).toEqual(preferences)
    expect(sections.stage.beats.map(({ title }) => title)).toEqual(["AND", "OR"])
    expect(sections.stage.answers.map(({ text }) => text)).toEqual(["False. My key is [key removed]", "True."])
    expect(sections.stage.steers.map(({ signal }) => signal)).toEqual(["harder"])
    expect(sections.diagrams.map(({ body }) => body.title)).toEqual(["AND"])
    expect(sections.billing.plan).toMatchObject({ plan: "pro", status: "active" })
    expect(sections.billing.thisMonth.sources[0]).toMatchObject({ source: "chat", calls: 1, microCents: 20_000 })
    expect(sections.billing.ageAttestation?.decision).toMatchObject({ _tag: "Allowed", countryCode: "FR" })
  })

  test("holds no secret, not even a key the learner pasted into an answer", function* () {
    const { bundle, text } = yield* (yield* taught).exportNow
    expect(text).toContain("[key removed]")
    expect(text).not.toContain(PASTED)
    expect(text).not.toMatch(/sk-ant-|sk_(?:live|test)_|whsec_|cus_|sub_1|learner_secrets|ciphertext/u)
    expect(Object.keys(bundle.sections as object).sort()).toEqual([
      "billing",
      "courses",
      "diagrams",
      "events",
      "learnerId",
      "preferences",
      "skillStates",
      "stage"
    ])
    expect(bundle.notIncluded).toEqual([expect.stringContaining("they are secrets")])
  })

  test("is the same archive for the same data, and has another digest once anything in it changes", function* () {
    const { exportNow } = yield* taught
    const first = yield* exportNow
    expect((yield* exportNow).text).toBe(first.text)
    yield* TestClock.adjust("1 hour")
    const later = yield* exportNow
    expect(later.bundle.exportedAt).not.toBe(first.bundle.exportedAt)
    expect(later.bundle.sha256).toBe(first.bundle.sha256)

    const { createHash } = yield* Effect.promise(() => import("node:crypto"))
    expect(first.bundle.sha256).toBe(createHash("sha256").update(canonicalJson(first.bundle.sections)).digest("hex"))
    expect(yield* verifyExport(first.text)).toBe(true)
    expect(yield* verifyExport(first.text.replace("So it is false", "So it is true"))).toBe(false)
    expect(yield* verifyExport("{}")).toBe(false)
  })

  test("reads every page of a long history", function* () {
    const { exportNow } = yield* taught
    const [whole] = (yield* decodeSections((yield* exportNow).bundle.sections)).events
    const many = Array.from({ length: 1203 }, (_, index) => ({ ...whole!, seq: index + 1 }))
    const store = yield* LearnerStore
    const paged = LearnerStore.of({
      ...store,
      exportMyData: ({ afterSeq = 0, limit = 100 }) => {
        const rest = many.filter(({ seq }) => seq > afterSeq)
        const events = rest.slice(0, limit)
        return Effect.succeed({ events, nextAfterSeq: rest.length > limit ? (events.at(-1)?.seq ?? null) : null })
      }
    })
    const stage = yield* Layer.build(Layer.merge(MemoryStage([]), Settings))
    const { bundle } = yield* ExportBundler.use((bundler) => bundler.export(learnerId, noByoKey)).pipe(
      Effect.provideService(LearnerStore, paged),
      Effect.provide(stage)
    )
    expect((yield* decodeSections(bundle.sections)).events).toHaveLength(1203)
  })
})

describe("canonicalJson", () => {
  it("sorts keys at every depth, keeps lists in order and has no spaces", () => {
    expect(canonicalJson({ b: [2, { d: null, c: "x y" }], a: true })).toBe('{"a":true,"b":[2,{"c":"x y","d":null}]}')
    expect(canonicalJson({ a: 1, b: 2 })).toBe(canonicalJson({ b: 2, a: 1 }))
  })
})

describe("withoutSecrets", () => {
  it("takes out every shape of key at any depth, and leaves the words around it", () => {
    const keys = ["sk-ant-api03-abcdefgh", "sk_live_abcdefgh", "sk_test_abcdefgh", "whsec_abcdefgh", "rk_live_abcdefgh"]
    for (const key of keys) {
      expect(withoutSecrets({ a: [{ b: `it is ${key}, see` }] }), key).toEqual({
        a: [{ b: "it is [key removed], see" }]
      })
    }
    expect(withoutSecrets({ a: "ask-anthropic is fine", n: 1, z: null })).toEqual({
      a: "ask-anthropic is fine",
      n: 1,
      z: null
    })
  })
})
