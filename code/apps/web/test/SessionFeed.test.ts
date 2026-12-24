import { emptyStage } from "./support/stage.ts"
import { SessionFeedLive } from "../src/session/SessionFeed.ts"
import { describe, expect, it } from "@effect/vitest"
import { Cause, Effect, Exit, Fiber, Layer, Schema, Stream } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { SubmitAnswer } from "@tutor/core/ports/StageStore"
import { CourseId, SessionHandle } from "@tutor/domain"
import { NodeId } from "@tutor/domain/beat"
import { ApiFailed } from "@tutor/core/client"
import { answersFor, fakeApi } from "./support/api.ts"
import { type FakeSocket, fakeSockets } from "./support/sockets.ts"
import { SessionFeed } from "@tutor/client/stage"

const courseId = CourseId.make("logic")
const moved = { _tag: "ProjectionChanged", courseId, seq: 1 }
const redrawn = { _tag: "DiagramChanged", diagramId: "beat-1", courseId, revision: 2 }

/** The real feed over a scripted socket, with every word it gives counted. */
const listen = (dialled?: (socket: FakeSocket) => void) =>
  Effect.gen(function* () {
    const { layer, sockets } = fakeSockets(dialled)
    let heard = 0
    const fiber = yield* Effect.flatMap(SessionFeed, (feed) =>
      Stream.runForEach(feed.changes(courseId), () => Effect.sync(() => heard++))
    ).pipe(
      Effect.provide(SessionFeedLive.pipe(Layer.provide([layer, fakeApi(answersFor("ada@example.com")).layer]))),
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
  it.effect("gives word as it opens and at each change to the course or its stage, and at nothing else", () =>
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
      socket.says(redrawn)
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

/** The real feed over a server that gives these answers, with each request it got. */
const served = (answer: () => Response) => {
  const requests: Array<{ readonly call: string; readonly body: unknown }> = []
  const http = HttpClient.make((request, url) =>
    Effect.sync(() => {
      const { body } = request
      const text = body._tag === "Uint8Array" ? new TextDecoder().decode(body.body) : "null"
      requests.push({ call: `${request.method} ${url.pathname}`, body: JSON.parse(text) })
      return HttpClientResponse.fromWeb(request, answer())
    })
  )
  const layer = SessionFeedLive.pipe(Layer.provide([fakeSockets().layer, Layer.succeed(HttpClient.HttpClient, http)]))
  // The page's own origin, which its relative URLs resolve against.
  fakeApi(answersFor(null))
  return { requests, layer }
}

describe("the stage over HTTP", () => {
  const sessionId = SessionHandle.make("session-1")
  const at = "2026-12-19T09:00:00.000Z"

  it.effect("reads a course's stage, and says why when it can't", () =>
    Effect.gen(function* () {
      const read = (answer: () => Response) => {
        const { layer, requests } = served(answer)
        return Effect.map(
          Effect.provide(
            SessionFeed.use((feed) => feed.stage(courseId)),
            layer
          ),
          (stage) => ({
            stage,
            requests
          })
        )
      }
      const open = yield* read(() => Response.json({ ...emptyStage(courseId), sessionId }))
      expect(open.stage.sessionId).toBe("session-1")
      expect(open.requests.map(({ call }) => call)).toEqual(["GET /api/courses/logic/stage"])
      const refused = yield* Effect.exit(read(() => Response.json({ _tag: "SignedOut" }, { status: 401 })))
      expect(statusOf(refused)).toBe(401)
    })
  )

  it.effect("sends answers and steers with the session they're for, and takes own nodes off by name", () => {
    const eventId = "0196f1a4-0000-7000-8000-000000000001"
    const sent = { eventId, beatId: "beat-1", pickedNodeId: "p1", text: "Half knowing" }
    const answer = { ...sent, sessionId }
    const own = {
      nodeId: "own:1",
      courseId,
      skillId: "validity",
      beatId: "beat-1",
      under: "p1",
      text: "Half",
      createdAt: at
    }
    const answers = [
      { answer: { ...answer, answerId: "answer-1", submittedAt: at }, ownNode: null },
      { sessionId, beatId: "beat-1", signal: "harder", at },
      own
    ]
    const { layer, requests } = served(() => Response.json(answers.shift()))
    return Effect.gen(function* () {
      const feed = yield* SessionFeed
      yield* feed.answer(yield* Schema.decodeEffect(SubmitAnswer)(answer))
      yield* feed.steer({ sessionId, signal: "harder" })
      yield* feed.removeOwnNode({ sessionId, nodeId: NodeId.make("own:1") })
      expect(requests).toEqual([
        { call: "POST /api/sessions/session-1/answers", body: sent },
        { call: "POST /api/sessions/session-1/steer", body: { signal: "harder" } },
        { call: "DELETE /api/sessions/session-1/own-nodes/own%3A1", body: null }
      ])
    }).pipe(Effect.provide(layer))
  })
})
