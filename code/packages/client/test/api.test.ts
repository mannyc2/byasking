import { expect, it } from "@effect/vitest"
import { ApiClient, ApiFailed } from "@tutor/core/client"
import { CourseId, EventId, SkillId } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { Query, Renderer } from "effect/ui"
import { CopyCourse, VoidCheck } from "../src/courses.ts"
import { GetCourse, GetMe, GetSkillHistory } from "../src/reads.ts"
import { SaveKey } from "../src/settings.ts"

const courseId = CourseId.make("meno")
const skillId = SkillId.make("start")
const checkId = EventId.make("0190a000-0000-4000-8000-000000000001")

/** A client whose every method records what it's asked, and answers with `answer`. */
const recording = (answer: Effect.Effect<unknown, object>) => {
  const asked: Array<readonly [unknown, { readonly payload?: { readonly eventId?: string } }]> = []
  const group = new Proxy({}, { get: (_, name) => (request: object) => (asked.push([name, request]), answer) })
  const client = { open: group, read: group, write: group, manage: group } as unknown as ApiClient["Service"]
  return { asked, layer: Layer.succeed(ApiClient, client) }
}

it.effect("spreads flat args over the request, with what's fixed", () => {
  const { asked, layer } = recording(Effect.succeed({ email: null }))
  return Effect.gen(function* () {
    yield* GetMe.get({})
    yield* GetCourse.get({ courseId })
    yield* GetSkillHistory.get({ courseId, skillId })
    expect(asked).toEqual([
      ["get_me", {}],
      ["get_course", { params: { courseId } }],
      ["get_skill_history", { query: { courseId, skillId, limit: 50 } }]
    ])
  }).pipe(
    Effect.provide(
      Layer.mergeAll(GetMe.layer, GetCourse.layer, GetSkillHistory.layer).pipe(
        Layer.provide(layer),
        Layer.provideMerge(Query.layer())
      )
    )
  )
})

it.effect("gives each write its own event id, and sends nothing the endpoint doesn't take", () => {
  const { asked, layer } = recording(Effect.void)
  return Effect.gen(function* () {
    const copy = yield* CopyCourse
    const take = yield* VoidCheck
    yield* copy({ courseId })
    yield* copy({ courseId })
    yield* take({ courseId, skillId, checkId })
    const ids = asked.map(([, request]) => request.payload?.eventId)
    expect(new Set(ids).size).toBe(3)
    expect(asked[2]).toEqual(["void_check", { payload: { checkId, eventId: ids[2] } }])
    expect(Object.keys((VoidCheck.args as unknown as Schema.Struct<{}>).fields).sort()).toEqual([
      "checkId",
      "courseId",
      "skillId"
    ])
    expect("eventId" in (SaveKey.args as unknown as Schema.Struct<{}>).fields).toBe(false)
  }).pipe(
    Effect.provide(
      Layer.mergeAll(CopyCourse.layer, VoidCheck.layer).pipe(Layer.provide(layer), Layer.provideMerge(Query.layer()))
    ),
    Effect.provideService(Renderer.Refs, Renderer.Refs.of({ lookup: () => Effect.succeedNone }))
  )
})

it.effect("says why a call failed as ApiFailed", () => {
  const { layer } = recording(Effect.fail({ _tag: "UnknownCourse" }))
  return Effect.gen(function* () {
    const failed = yield* Effect.flip(GetCourse.get({ courseId }))
    expect(failed).toBeInstanceOf(ApiFailed)
    expect(failed).toMatchObject({ status: 404, reason: "UnknownCourse" })
  }).pipe(Effect.provide(GetCourse.layer.pipe(Layer.provide(layer), Layer.provideMerge(Query.layer()))))
})
