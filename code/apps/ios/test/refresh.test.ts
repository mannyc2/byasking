import { describe, expect, it } from "@effect/vitest"
import { CourseId, SkillId } from "@tutor/domain"
import { Deferred, Effect } from "effect"
import { TestClock } from "effect/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { IosRoute } from "../src/routes.ts"
import { type Answer, goTo, openApp } from "./support/phone.ts"
import { adasPhone, atMorning, refreshControl, text, usual } from "./support/records.ts"

const course = { courseId: CourseId.make("logic") }
const skill = { ...course, skillId: SkillId.make("truth-tables") }

/** Every screen a pull refreshes, with words it shows once it has loaded and one of the reads behind it. */
const screens = [
  ["Today", IosRoute.Today(), "Geometry", "/api/courses"],
  ["Courses", IosRoute.Courses({ search: {} }), "Your courses", "/api/courses"],
  ["a course", IosRoute.Course({ params: course }), "Next up: Validity.", "/api/courses/logic"],
  ["a skill", IosRoute.Skill({ params: skill }), "What trips you up", "/api/skills/history"],
  ["History", IosRoute.History({ search: { kind: "all" } }), "Claude Code taught", "/api/export"]
] as const

const spinning = Locator.make("a turning refresh control", (root) =>
  refreshControl.all(root).filter((node) => node.props?.["value"] === true)
)

describe("Pull to refresh", () => {
  it.effect.each(screens)("on %s spins until the answers are back, and only for a pull", ([, route, words, path]) => {
    let slow: Deferred.Deferred<void> | undefined
    const { api, layer } = adasPhone({
      [path]: (): Answer => {
        const response = usual[path]?.() ?? new Response(null, { status: 404 })
        return slow === undefined ? response : Effect.as(Deferred.await(slow), response)
      }
    })
    /** A request goes out over a few real promises, between the screen's own steps. */
    const askedAfter = (count: number) =>
      Effect.promise(() => new Promise((done) => setImmediate(done))).pipe(
        Effect.andThen(TestHost.settle),
        Effect.repeat({ until: () => api.count(path) > count, times: 20 }),
        Effect.andThen(Effect.sync(() => expect(api.count(path)).toBeGreaterThan(count)))
      )
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(route)
      yield* play.expect(text(words)).toExist()
      yield* play.expect(spinning).toBeAbsent()

      const first = api.count(path)
      slow = yield* Deferred.make<void>()
      yield* play.fire(refreshControl, "refresh")
      yield* askedAfter(first)
      yield* play.expect(spinning).toExist()
      yield* Deferred.succeed(slow, undefined)
      yield* play.expect(spinning).toBeAbsent()

      // Back in the app after a while, the screen reads again by itself.
      const second = api.count(path)
      slow = yield* Deferred.make<void>()
      yield* TestHost.setVisible(false)
      yield* TestClock.adjust("2 minutes")
      yield* TestHost.setVisible(true)
      yield* askedAfter(second)
      yield* play.expect(spinning).toBeAbsent()
      yield* Deferred.succeed(slow, undefined)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})
