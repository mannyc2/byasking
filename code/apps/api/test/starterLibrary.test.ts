import { describe, expect, it } from "@effect/vitest"
import { Console, Effect, Layer, Ref } from "effect"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { catalogueD1 } from "@tutor/course/db/memory"
import { STARTER_LIBRARY } from "@tutor/course/seeds/library/index"
import { FailureCounter, type FailurePoint } from "../src/errorReporter.ts"
import { catalogueOver } from "../src/services.ts"
import { libraryInstanceId, startLibrary, starterLibraryWorkflow } from "../src/workflows/starterLibraryWorkflow.ts"
import { memorySteps, StepJournal } from "../src/workflows/steps.ts"
import { CryptoLive } from "../src/testing/bindings.ts"

const NOON = Date.UTC(2026, 11, 23, 12)
const HOUR = 3_600_000
const ids = STARTER_LIBRARY.map(({ courseId }) => courseId)

const site = () => catalogueOver(catalogueD1().d1).pipe(Layer.provideMerge(CryptoLive))

const watched = () => {
  const seen = { lines: [] as Array<string>, points: [] as Array<FailurePoint> }
  const layer = Layer.mergeAll(
    CryptoLive,
    Layer.succeed(FailureCounter, { writeDataPoint: (point) => void seen.points.push(point) }),
    Layer.succeed(Console.Console, { ...globalThis.console, error: (...args) => void seen.lines.push(args.join(" ")) })
  )
  return { seen, layer }
}

describe("the starter library workflow", () => {
  it.effect("fills an empty catalogue, a step for each course, and changes nothing the next time", () =>
    Effect.gen(function* () {
      const store = yield* CourseStore
      expect((yield* store.listPublicCourses({ query: "", limit: 50 })).courses).toEqual([])

      const first = yield* starterLibraryWorkflow()
      expect(first.courses).toEqual(ids.map((courseId) => ({ courseId, version: 1, unchanged: false })))
      expect(yield* Effect.flatMap(StepJournal, Ref.get)).toEqual(
        ids.map((courseId) => ({ name: `publish ${courseId}`, outcome: "ran" }))
      )
      const { courses } = yield* store.listPublicCourses({ query: "", limit: 50 })
      expect(courses.map(({ courseId }) => courseId).toSorted()).toEqual(ids.toSorted())

      const nextDay = yield* starterLibraryWorkflow().pipe(Effect.provide(Layer.fresh(memorySteps)))
      expect(nextDay.courses).toEqual(ids.map((courseId) => ({ courseId, version: 1, unchanged: true })))
    }).pipe(Effect.provide(Layer.mergeAll(memorySteps, site())))
  )

  it.effect("has one instance a day, and a new one as soon as the library changes", () =>
    Effect.gen(function* () {
      const id = yield* libraryInstanceId(NOON)
      expect(id).toMatch(/^starter-library-[0-9a-f]{16}-2026-12-23$/)
      expect(yield* libraryInstanceId(NOON + HOUR)).toBe(id)
      expect(yield* libraryInstanceId(NOON + 24 * HOUR)).not.toBe(id)
      expect(yield* libraryInstanceId(NOON, STARTER_LIBRARY.slice(1))).not.toBe(id)
    }).pipe(Effect.provide(CryptoLive))
  )

  it.effect("says nothing when the day's instance is there, and reports one that can't start", () => {
    const { layer, seen } = watched()
    return Effect.gen(function* () {
      yield* startLibrary(NOON, () =>
        Effect.die(new Error("(instance.already_exists) Provided id already exists. Provide a different id."))
      )
      expect(seen).toEqual({ lines: [], points: [] })
      yield* startLibrary(NOON, () => Effect.die(new Error("Workflows is down")))
      expect(seen.points).toEqual([{ indexes: ["library_workflow"], blobs: ["library_workflow"], doubles: [1] }])
      expect(seen.lines[0]).toContain("Workflows is down")
    }).pipe(Effect.provide(layer))
  })
})
