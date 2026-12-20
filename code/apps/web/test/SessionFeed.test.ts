import { describe, expect, it } from "@effect/vitest"
import { Cause, Effect, Exit, Fiber, Layer, Stream } from "effect"
import { TestClock } from "effect/testing"
import { CourseId } from "@tutor/domain"
import { ApiFailed } from "../src/services/apiClient.ts"
import { SessionFeed } from "../src/session/SessionFeed.ts"
import { answersFor, fakeApi } from "./support/api.ts"
import { type FakeSocket, fakeSockets } from "./support/sockets.ts"

const courseId = CourseId.make("logic")
const moved = { _tag: "ProjectionChanged", courseId, seq: 1 }

/** The real feed over a scripted socket, with every word it gives counted. */
const listen = (dialled?: (socket: FakeSocket) => void) =>
  Effect.gen(function* () {
    const { layer, sockets } = fakeSockets(dialled)
    let heard = 0
    const fiber = yield* Effect.flatMap(SessionFeed, (feed) =>
      Stream.runForEach(feed.changes(courseId), () => Effect.sync(() => heard++))
    ).pipe(
      Effect.provide(SessionFeed.layerHttp.pipe(Layer.provide([layer, fakeApi(answersFor("ada@example.com")).layer]))),
      Effect.forkChild
    )
    yield* TestClock.adjust("1 millis")
    const [socket] = sockets
    if (socket === undefined) throw new Error("The feed dialled no socket.")
    return { fiber, socket, sockets, heard: () => heard }
  })
const settled = TestClock.adjust("1 millis")
const statusOf = (exit: Exit.Exit<unknown, ApiFailed>) => {
  const error = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
  return error instanceof ApiFailed ? error.status : undefined
}

describe("the session socket", () => {
  it.effect("gives word as it opens and at each change to the course, and at nothing else", () =>
    Effect.gen(function* () {
      const { fiber, heard, socket } = yield* listen()
      expect(socket.url).toBe("wss://tutor.test/api/live?course=logic")
      expect(heard()).toBe(1)
      socket.says(moved)
      yield* settled
      expect(heard()).toBe(2)
      // News the page has no use for, or can't read. None of it is a drop.
      const others = [
        { _tag: "JobChanged", jobId: "job-1", status: "running" },
        { _tag: "SomethingNewer", courseId },
        { _tag: "ProjectionChanged" },
        "not json",
        ""
      ]
      for (const frame of others) socket.says(frame)
      yield* settled
      expect(heard()).toBe(2)
      socket.says(moved)
      yield* settled
      expect(heard()).toBe(3)
      yield* Fiber.interrupt(fiber)
    })
  )

  for (const [how, end] of [
    ["is closed", (socket: FakeSocket) => socket.drops()],
    ["is closed politely", (socket: FakeSocket) => socket.drops(1000)],
    ["fails", (socket: FakeSocket) => socket.errors()]
  ] as const) {
    it.effect(`fails with no status when the socket ${how}`, () =>
      Effect.gen(function* () {
        const { fiber, socket } = yield* listen()
        end(socket)
        expect(statusOf(yield* Fiber.await(fiber))).toBe(0)
      })
    )
  }

  it.effect("gives up on a socket that never opens", () =>
    Effect.gen(function* () {
      const { fiber, heard } = yield* listen(() => {})
      yield* TestClock.adjust("10 seconds")
      expect(statusOf(yield* Fiber.await(fiber))).toBe(0)
      expect(heard()).toBe(0)
    })
  )

  it.effect("closes the socket when the page stops listening", () =>
    Effect.gen(function* () {
      const { fiber, heard, socket, sockets } = yield* listen()
      expect(socket.readyState).toBe(1)
      yield* Fiber.interrupt(fiber)
      expect(socket.readyState).toBe(3)
      socket.says(moved)
      yield* settled
      expect(heard()).toBe(1)
      expect(sockets.length).toBe(1)
    })
  )
})
