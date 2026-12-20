import { describe, expect, it, layer } from "@effect/vitest"
import { Effect, Layer, Option, Redacted, Ref, Result, Schema } from "effect"
import { Tool } from "effect/ai"
import { HttpClientRequest, HttpRouter, HttpServer, HttpServerRequest } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { serveHttpApi, toHttpApi } from "@tutor/capability"
import {
  CourseId,
  CourseVersion,
  type EventId,
  IdempotencyConflict,
  Level,
  SkillId,
  TextRejected,
  VersionConflict,
  WriteRefused
} from "@tutor/domain"
import { correctGrade, GradeBook, Grades } from "../src/capabilities/grades.ts"
import {
  getSettings,
  type LearnerPreferences,
  mergeAppearance,
  Settings,
  SettingsStore,
  updateSettings
} from "../src/capabilities/settings.ts"
import { editSkillMap, type EditSkillMap, SkillMapEditor, SkillMaps } from "../src/capabilities/skillMap.ts"
import { isAnthropicKey, KeyVault, lastFourOf } from "../src/ports/KeyVault.ts"
import {
  apiContracts,
  ClientInteraction,
  CurrentPrincipal,
  DecodeErrors,
  HttpCapabilities,
  LearnerStore,
  LearnerStoreLive,
  type Principal,
  RequireScope
} from "../src/index.ts"
import { MemoryTx } from "./memoryStore.ts"
import { AppServices, course, everything, newCourse, requestServices, tables, uuid } from "./world.ts"

const KEY = Redacted.make(`sk-ant-api03-${"x".repeat(80)}WXYZ`)

describe("KeyVault.inMemory", () => {
  it.effect("keeps the key, and shows nothing of it but its last four", () =>
    Effect.gen(function* () {
      const vault = yield* KeyVault
      expect(yield* vault.keyStatus).toEqual({ configured: false, lastFour: null, updatedAt: null })
      const status = yield* vault.putAnthropicKey(KEY)
      expect(status).toMatchObject({ configured: true, lastFour: "WXYZ" })
      expect(JSON.stringify(status)).not.toContain("sk-ant")
      expect(JSON.stringify({ key: KEY })).not.toContain("sk-ant")
      expect(Option.map(yield* vault.getAnthropicKey, Redacted.value)).toEqual(Option.some(Redacted.value(KEY)))
      expect(yield* vault.deleteAnthropicKey).toBe(true)
      expect(yield* vault.deleteAnthropicKey).toBe(false)
      expect(yield* vault.getAnthropicKey).toEqual(Option.none())
    }).pipe(Effect.provide(KeyVault.inMemory))
  )

  it("tells an Anthropic key by its shape", () => {
    expect(isAnthropicKey(KEY)).toBe(true)
    expect(lastFourOf(KEY)).toBe("WXYZ")
    for (const bad of ["", "sk-ant-short", `sk-proj-${"x".repeat(40)}`, `sk-ant-${"x".repeat(30)} `]) {
      expect(isAnthropicKey(Redacted.make(bad))).toBe(false)
    }
  })
})

const start: LearnerPreferences = {
  timeZone: "UTC",
  nudgesEnabled: false,
  nudgeTime: "08:30",
  appearance: { theme: "light", motion: "device", pace: null }
}

/** Settings in a Ref, refusing a time zone the way the learner's store does. */
const MemorySettings = Layer.effect(
  SettingsStore,
  Effect.map(Ref.make(start), (stored) =>
    SettingsStore.of({
      get: Ref.get(stored),
      update: (patch) =>
        patch.timeZone === "Mars/Olympus"
          ? Effect.fail(new TextRejected({ field: "timeZone", reason: "it isn't an IANA time zone" }))
          : Ref.updateAndGet(stored, (s) => ({
              timeZone: patch.timeZone ?? s.timeZone,
              nudgesEnabled: patch.nudgesEnabled ?? s.nudgesEnabled,
              nudgeTime: patch.nudgeTime ?? s.nudgeTime,
              appearance: mergeAppearance(s.appearance, patch.appearance)
            }))
    })
  )
)

layer(Settings.pipe(Layer.provideMerge(MemorySettings)))("get_settings and update_settings", (it) => {
  it.effect("change only what the patch names", () =>
    Effect.gen(function* () {
      const get = yield* getSettings.service
      const update = yield* updateSettings.service
      expect(yield* get({})).toEqual(start)
      const changed = yield* update({ nudgesEnabled: true, nudgeTime: "07:15", appearance: { theme: "dark" } })
      expect(changed).toEqual({
        ...start,
        nudgesEnabled: true,
        nudgeTime: "07:15",
        appearance: { theme: "dark", motion: "device", pace: null }
      })
      expect((yield* update({ appearance: { pace: 300 } })).appearance).toEqual({
        theme: "dark",
        motion: "device",
        pace: 300
      })
      expect(yield* Effect.flip(update({ timeZone: "Mars/Olympus" }))).toMatchObject({ _tag: "TextRejected" })
    })
  )

  it("take times of day and paces only in range", () => {
    const decode = Schema.decodeUnknownOption(updateSettings.spec.input)
    expect(Option.isSome(decode({ nudgeTime: "23:59" }))).toBe(true)
    for (const bad of [{ nudgeTime: "24:00" }, { nudgeTime: "8:30" }, { appearance: { pace: 100 } }]) {
      expect(decode(bad)).toEqual(Option.none())
    }
  })

  it("let agents read the settings but only the learner's own pages change them", () => {
    expect(getSettings.spec.scope).toBe("tutor:read")
    expect(getSettings.spec.mcp?.exposed).toBe(true)
    expect(updateSettings.spec.scope).toBe("tutor:manage")
    expect(updateSettings.spec.mcp).toBeUndefined()
    expect([getSettings.endpoint, updateSettings.endpoint]).toEqual([undefined, undefined])
  })
})

const learner: Principal = { ...everything, client: "web", agent: "web" }

/**
 * One caller's store and grade book over the same memory, with the jobs and transcripts a request brings too. The
 * shared store comes first: where merged layers both give a service, the first one's is kept.
 */
const learnerOf = (caller: Principal) =>
  Layer.mergeAll(
    Layer.mergeAll(LearnerStoreLive, GradeBook.layer, Layer.succeed(CurrentPrincipal, caller)).pipe(
      Layer.provideMerge(MemoryTx(caller))
    ),
    requestServices(caller),
    ClientInteraction.firstParty
  )
const grading = Grades.pipe(Layer.provideMerge(learnerOf(learner)))

/** A course with one session and one wrong check on truth tables: the check's id is uuid(3). */
const withWrongCheck = Effect.gen(function* () {
  const store = yield* LearnerStore
  const skills = newCourse.skills.map((s) => ({
    ...s,
    id: SkillId.make(s.id),
    prerequisites: s.prerequisites.map((p) => SkillId.make(p))
  }))
  yield* store.createCourse({ ...newCourse, courseId: course, skills })
  const { sessionId } = yield* store.startSession({ eventId: uuid(2), courseId: course })
  const check = {
    eventId: uuid(3),
    sessionId,
    skillId: tables,
    kind: "practice",
    prompted: false,
    hintCount: 0
  } as const
  yield* store.recordCheck(
    { ...check, outcome: "wrong", targetLevel: Level.make(1) },
    {
      outcome: "wrong",
      grader: { _tag: "Agent" }
    }
  )
})

const historyOf = Effect.flatMap(LearnerStore, (store) => store.getSkillHistory({ courseId: course, skillId: tables }))

describe("correct_grade", () => {
  it.effect("voids the agent's grade, records the learner's, and answers a retry the same way", () =>
    Effect.gen(function* () {
      yield* withWrongCheck
      const correct = yield* correctGrade.service
      const input = { eventId: uuid(10), checkId: uuid(3), outcome: "correct", reason: "I had it right" } as const
      const corrected = yield* correct(input)
      expect(corrected).toMatchObject({ skillId: tables, checkId: uuid(10), from: "wrong", to: "correct" })
      expect(yield* correct(input)).toEqual(corrected)
      const { checks } = yield* historyOf
      expect(checks.map(({ checkId, outcome, voided }) => [checkId, outcome, voided])).toEqual([
        [uuid(10), "correct", false],
        [uuid(3), "wrong", true]
      ])
    }).pipe(Effect.provide(grading))
  )

  it.effect("refuses an unknown or voided check, and gives a refused write's own reason", () =>
    Effect.gen(function* () {
      yield* withWrongCheck
      const correct = yield* correctGrade.service
      const unknown = yield* Effect.flip(correct({ eventId: uuid(11), checkId: uuid(99), outcome: "correct" }))
      expect(unknown).toMatchObject({ _tag: "UnknownCheck", checkId: uuid(99) })
      yield* correct({ eventId: uuid(12), checkId: uuid(3), outcome: "partial" })
      const voided = yield* Effect.flip(correct({ eventId: uuid(13), checkId: uuid(3), outcome: "correct" }))
      expect(voided._tag).toBe("UnknownCheck")
      const reused = yield* Effect.flip(correct({ eventId: uuid(12), checkId: uuid(3), outcome: "correct" }))
      expect(reused._tag).toBe("IdempotencyConflict")
    }).pipe(Effect.provide(grading))
  )

  it("is the learner's alone, over HTTP only", () => {
    expect(correctGrade.spec.scope).toBe("tutor:manage")
    expect(correctGrade.spec.mcp).toBeUndefined()
    expect([correctGrade.endpoint.method, correctGrade.endpoint.path]).toEqual(["POST", "/api/checks/:checkId/correct"])
  })

  const groups = { ...apiContracts, manage: [...apiContracts.manage, correctGrade] } as const
  const Api = toHttpApi(groups, { decodeErrors: DecodeErrors, authorize: RequireScope })
  const serverFor = (caller: Principal) => {
    const PerRequest = HttpRouter.middleware<{ provides: Layer.Success<ReturnType<typeof learnerOf>> }>()(
      Effect.map(Layer.build(learnerOf(caller)), (services) => (answer) => Effect.provideContext(answer, services))
    )
    return serveHttpApi(Api, groups).pipe(
      Layer.provide(Layer.mergeAll(DecodeErrors.layer, RequireScope.layer, HttpCapabilities, Grades)),
      Layer.provide(AppServices),
      Layer.provideMerge(PerRequest.layer),
      Layer.provideMerge(HttpServer.layerServices)
    )
  }
  const post = (path: string, body: unknown) =>
    Effect.gen(function* () {
      const app = yield* HttpRouter.toHttpEffect(HttpApiBuilder.layer(Api))
      const request = yield* HttpClientRequest.bodyJson(HttpClientRequest.post(`http://localhost${path}`), body)
      const response = yield* app.pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(request))
      )
      const text = response.body._tag === "Uint8Array" ? new TextDecoder().decode(response.body.body) : "null"
      return { status: response.status, body: JSON.parse(text) }
    }).pipe(Effect.scoped)

  layer(serverFor(learner))("over HTTP", (it) => {
    it.effect("answers at the check's own path, and refuses a reason that isn't plain text", () =>
      Effect.gen(function* () {
        const at = (checkId: EventId) => `/api/checks/${checkId}/correct`
        expect(yield* post(at(uuid(3)), { eventId: uuid(30), checkId: uuid(3), outcome: "correct" })).toMatchObject({
          status: 404,
          body: { _tag: "UnknownCheck" }
        })
        const link = { eventId: uuid(31), checkId: uuid(3), outcome: "correct", reason: "see https://x.example" }
        expect(yield* post(at(uuid(3)), link)).toMatchObject({ status: 422, body: { _tag: "TextRejected" } })
      })
    )
  })

  layer(serverFor({ ...learner, scopes: ["tutor:read", "tutor:write"] }))("over HTTP, for an agent", (it) => {
    it.effect("is refused without the manage scope", () =>
      Effect.gen(function* () {
        const sent = yield* post(`/api/checks/${uuid(3)}/correct`, {
          eventId: uuid(32),
          checkId: uuid(3),
          outcome: "wrong"
        })
        expect(sent).toMatchObject({ status: 403, body: { _tag: "ScopeMissing", needed: "tutor:manage" } })
      })
    )
  })
})

describe("edit_skill_map", () => {
  const v1 = CourseVersion.make(1)
  const edit = (change: EditSkillMap["edit"]): EditSkillMap => ({
    eventId: uuid(40),
    courseId: CourseId.make("logic"),
    expectedVersion: v1,
    edit: change
  })

  /** An editor that refuses a stale version and a reused eventId the way a store does. */
  const FakeEditor = Layer.succeed(
    SkillMapEditor,
    SkillMapEditor.of({
      edit: (input) =>
        input.expectedVersion !== v1
          ? Effect.fail(new VersionConflict({ courseId: input.courseId, currentVersion: v1 }))
          : input.eventId === uuid(41)
            ? Effect.fail(new WriteRefused({ reason: new IdempotencyConflict({ key: input.eventId }) }))
            : Effect.succeed({ courseId: input.courseId, version: CourseVersion.make(2), skills: [] })
    })
  )

  it.effect("runs through the editor and gives a refused write's own reason", () =>
    Effect.gen(function* () {
      const run = yield* editSkillMap.service
      const rename = edit({ _tag: "RenameSkill", skillId: tables, name: "Tables" })
      expect(yield* run(rename)).toMatchObject({ version: 2 })
      expect(yield* Effect.flip(run({ ...rename, expectedVersion: CourseVersion.make(3) }))).toMatchObject({
        _tag: "VersionConflict",
        currentVersion: 1
      })
      expect((yield* Effect.flip(run({ ...rename, eventId: uuid(41) })))._tag).toBe("IdempotencyConflict")
    }).pipe(Effect.provide(SkillMaps.pipe(Layer.provideMerge(FakeEditor))))
  )

  it("shows agents a tool that takes only well-formed edits", () => {
    expect(editSkillMap.spec.scope).toBe("tutor:write")
    expect(JSON.stringify(Tool.getJsonSchema(editSkillMap.tool))).toContain("^[a-z0-9][a-z0-9_-]{0,63}$")
    const decode = Schema.decodeUnknownResult(editSkillMap.spec.input)
    const split = (into: ReadonlyArray<unknown>) => ({
      ...edit({ _tag: "ReorderSkills", order: [] }),
      edit: { _tag: "SplitSkill", skillId: "tables", into }
    })
    expect(Result.isFailure(decode(split([{ id: "and", name: "And" }])))).toBe(true)
    expect(
      Result.isSuccess(
        decode(
          split([
            { id: "and", name: "And" },
            { id: "or", name: "Or" }
          ])
        )
      )
    ).toBe(true)
    expect(
      Result.isFailure(
        decode(
          split([
            { id: "And!", name: "And" },
            { id: "or", name: "Or" }
          ])
        )
      )
    ).toBe(true)
  })
})
