import { describe, expect, it } from "@effect/vitest"
import { Cause, Effect, Exit, Fiber, Schema, Stream } from "effect"
import { TestClock } from "effect/testing"
import { CourseView } from "@tutor/core/views"
import { CourseId } from "@tutor/domain"
import { ApiFailed } from "../src/services/apiClient.ts"
import { follow } from "../src/session/SessionLive.ts"
import { logic } from "./support/api.ts"

const courseId = CourseId.make("logic")
const course = Schema.decodeSync(Schema.toCodecJson(CourseView))(logic)

/** A feed from scripts: each course read, and how often each socket spoke, which ends the way that socket closed. */
const scripted = (reads: Array<number>, sockets: Array<{ readonly says: number; readonly closes: number }>) => {
  let read = 0
  let opened = 0
  return {
    reads: () => read,
    opened: () => opened,
    feed: {
      course: () =>
        Effect.suspend(() => {
          const status = reads[read++] ?? 200
          return status === 200
            ? Effect.succeed({ ...course, title: `Read ${read}` })
            : Effect.fail(new ApiFailed({ status }))
        }),
      changes: () =>
        Stream.suspend(() => {
          const socket = sockets[opened++] ?? { says: 0, closes: 404 }
          return Stream.concat(
            Stream.map(Stream.fromIterable(Array.from({ length: socket.says })), () => undefined),
            Stream.fail(new ApiFailed({ status: socket.closes }))
          )
        })
    }
  }
}
const statusOf = (exit: Exit.Exit<unknown, ApiFailed>) =>
  Exit.isFailure(exit) ? (Cause.squash(exit.cause) as ApiFailed).status : undefined

describe("the live session feed", () => {
  it.effect("shows the course at once, then reads it again at every change, across a dropped socket", () =>
    Effect.gen(function* () {
      const seen: Array<string> = []
      const { feed, opened } = scripted(
        [],
        [
          { says: 2, closes: 0 },
          { says: 1, closes: 404 }
        ]
      )
      const fiber = yield* follow(feed, courseId).pipe(
        Stream.runForEach((live) =>
          Effect.sync(() => seen.push(`${live.course.title} ${live.connected ? "live" : "connecting"}`))
        ),
        Effect.forkChild
      )
      yield* TestClock.adjust("500 millis")
      const first = ["Read 1 connecting", "Read 2 live", "Read 3 live"]
      expect(seen).toEqual(first)
      // The second socket waits a second after the drop.
      expect(opened()).toBe(1)
      yield* TestClock.adjust("2 seconds")
      expect(statusOf(yield* Fiber.await(fiber))).toBe(404)
      // Read 4 asked why the socket dropped.
      expect(seen).toEqual([...first, "Read 5 live"])
    })
  )

  it.effect("stops at once for a signed-out page or a missing course, without opening a socket", () =>
    Effect.gen(function* () {
      for (const status of [401, 404]) {
        const { feed, opened, reads } = scripted([status], [])
        expect(statusOf(yield* follow(feed, courseId).pipe(Stream.runDrain, Effect.exit))).toBe(status)
        expect(reads()).toBe(1)
        expect(opened()).toBe(0)
      }
    })
  )

  it.effect("waits longer each time when sockets are refused, with the course still showing", () =>
    Effect.gen(function* () {
      const seen: Array<boolean> = []
      const { feed, opened } = scripted(
        [],
        Array.from({ length: 100 }, () => ({ says: 0, closes: 0 }))
      )
      const fiber = yield* follow(feed, courseId).pipe(
        Stream.runForEach(({ connected }) => Effect.sync(() => seen.push(connected))),
        Effect.forkChild
      )
      yield* TestClock.adjust("60 seconds")
      expect(seen).toEqual([false])
      // At 0, 1, 3, 7, 15 and 31 seconds.
      expect(opened()).toBe(6)
      yield* Fiber.interrupt(fiber)
    })
  )

  it.effect("stops when a dropped socket turns out to be a sign-in that ran out", () =>
    Effect.gen(function* () {
      const { feed, opened } = scripted([200, 200, 401], [{ says: 1, closes: 0 }])
      expect(statusOf(yield* follow(feed, courseId).pipe(Stream.runDrain, Effect.exit))).toBe(401)
      expect(opened()).toBe(1)
    })
  )

  it.effect("keeps trying while the API can't be reached", () =>
    Effect.gen(function* () {
      const { feed, reads } = scripted([0, 503, 200], [])
      const fiber = yield* Effect.forkChild(Stream.runDrain(follow(feed, courseId)))
      yield* TestClock.adjust("5 seconds")
      expect(statusOf(yield* Fiber.await(fiber))).toBe(404)
      expect(reads()).toBe(3)
    })
  )
})
