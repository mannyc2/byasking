import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { Locator } from "effect/ui/testing"
import { CourseId } from "@tutor/domain"
import { AppRoute } from "../src/routes.ts"
import { courses, dueReviews, geometry } from "./support/api.ts"
import { goTo, heading, morning, open, openApp } from "./support/app.ts"

const moved = { _tag: "ProjectionChanged", courseId: "geometry", seq: 2 }

describe("a session on the page", () => {
  it.effect("says it's connecting while its socket is away, with the course still showing", () => {
    const { layer, sockets } = open("/session/geometry")
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("Live")).toExist()
      sockets[0]?.drops()
      yield* play.expect(Locator.text("Connecting")).toExist()
      yield* play.expect(Locator.text("Live")).toBeAbsent()
      yield* play.expect(Locator.text("Level 3 of 5")).toExist()
      yield* TestClock.adjust("1 second")
      yield* play.expect(Locator.text("Live")).toExist()
      expect(sockets.length).toBe(2)
    }).pipe(Effect.provide(layer))
  })

  it.effect("makes the pages behind it read again, so the way back shows what the session did", () => {
    const answers: Record<string, () => Response> = {}
    const { layer, sockets } = open("/", { answers })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("2 reviews are due")).toExist()
      yield* goTo(AppRoute.Session({ params: { courseId: CourseId.make("geometry") } }))
      yield* play.expect(Locator.text("Level 3 of 5")).toExist()

      const skills = geometry.skills.map((skill) => ({ ...skill, level: 4 }))
      answers["/api/courses/geometry"] = () => Response.json({ ...geometry, skills })
      answers["/api/courses"] = () =>
        Response.json({ courses: courses.courses.map((course, i) => ({ ...course, due: i === 0 ? 1 : 0 })) })
      answers["/api/reviews/due"] = () => Response.json({ ...dueReviews, dueNow: dueReviews.dueNow.slice(1) })
      sockets[0]?.says(moved)
      yield* TestClock.adjust("1 millis")
      yield* play.expect(Locator.text("Level 4 of 5")).toExist()
      // Well inside the ten seconds the pages trust what they read.
      yield* goTo(AppRoute.Today())
      yield* play.expect(heading("1 review is due")).toExist()
    }).pipe(Effect.provide(layer))
  })
})
