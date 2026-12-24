import { describe, expect, it, vi } from "@effect/vitest"
import { CourseId, SessionHandle } from "@tutor/domain"
import { Deferred, Effect, Fiber, Layer, Ref, Stream } from "effect"
import { HttpClient, type HttpClientRequest, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import type { TakeTurn } from "@tutor/core/capabilities/hosted"
import { TurnLost, turnEvents } from "@tutor/client/hostedTurn"
import { HostedTurns } from "../src/session/agentStream.ts"

const utf8 = new TextEncoder()
const frame = (event: { readonly _tag: string; readonly [field: string]: unknown }) =>
  `data: ${JSON.stringify(event)}\n\n`
const bytesOf = (...chunks: ReadonlyArray<string>) => Stream.fromIterable(chunks.map((chunk) => utf8.encode(chunk)))

const says = (text: string) => ({ _tag: "TextDelta", text })
const done = { _tag: "Done", finishReason: "stop", inputTokens: 10, outputTokens: 4 }
const lost = (status: number) => new TurnLost({ status })
const request: TakeTurn = {
  courseId: CourseId.make("logic"),
  sessionId: SessionHandle.make("session-1"),
  message: "Teach me"
}

describe("a turn's events off the wire", () => {
  it.effect("come out whole however the bytes were cut", () =>
    Effect.gen(function* () {
      const wire = utf8.encode([says("What’s "), says("é?"), done].map(frame).join(""))
      // A byte at a time cuts every event, and every letter that takes more than one byte.
      const bytes = Stream.fromIterable(Array.from(wire, (byte) => Uint8Array.of(byte)))
      expect(yield* Stream.runCollect(turnEvents(bytes))).toEqual([says("What’s "), says("é?"), done])
    })
  )

  it.effect("carry what the tutor drew, a beat or a diagram of any type", () =>
    Effect.gen(function* () {
      const beat = {
        id: "b1",
        says: ["Look at this."],
        scene: {
          _tag: "ArtifactBlocks",
          label: "A quote",
          blocks: [{ _tag: "Quote", id: "q", text: "Know thyself", from: "Delphi" }]
        },
        cues: []
      }
      const diagram = {
        version: 3,
        type: "pie",
        title: "Votes",
        model: { slices: [] },
        outline: [{ text: "Guilty", depth: 0 }],
        signals: {}
      }
      const ready = { _tag: "DiagramReady", diagramId: "dgm-votes", revision: 2, diagram }
      const events = yield* Stream.runCollect(
        turnEvents(bytesOf(frame({ _tag: "BeatReady", beat }), frame(ready), frame(done)))
      )
      expect(events).toMatchObject([
        { _tag: "BeatReady", beat },
        { _tag: "DiagramReady", revision: 2, diagram: { type: "pie" } },
        { _tag: "Done" }
      ])
    })
  )

  it.effect("pass over one from a newer server, a comment and a broken one", () =>
    Effect.gen(function* () {
      const odd = [frame({ _tag: "Applause", loud: true }), ": keep-alive\n\n", "data: {not json\n\n"]
      const events = turnEvents(bytesOf(frame(says("a")), ...odd, frame(says("b")), frame(done)))
      expect(yield* Stream.runCollect(events)).toEqual([says("a"), says("b"), done])
    })
  )

  it.effect("stop at the one that ends the turn, even if the connection stays open", () =>
    Effect.gen(function* () {
      const failed = { _tag: "Failed", error: "BudgetExhausted", message: "Used up." }
      const open = Stream.concat(bytesOf(frame(failed), frame(says("late"))), Stream.never)
      expect(yield* Stream.runCollect(turnEvents(open))).toEqual([failed])
    })
  )

  it.effect("fail when the connection ends or breaks before the turn does", () =>
    Effect.gen(function* () {
      const heard = yield* Ref.make<ReadonlyArray<string>>([])
      const listen = (bytes: Stream.Stream<Uint8Array, unknown>) =>
        turnEvents(bytes).pipe(
          Stream.runForEach(({ _tag }) => Ref.update(heard, (tags) => [...tags, _tag])),
          Effect.flip
        )
      expect(yield* listen(bytesOf(frame(says("a"))))).toEqual(lost(0))
      expect(yield* listen(Stream.concat(bytesOf(frame(says("b"))), Stream.fail("reset")))).toEqual(lost(0))
      // What did come was passed on first.
      expect(yield* Ref.get(heard)).toEqual(["TextDelta", "TextDelta"])
    })
  )

  it.effect("fail once the tutor has been quiet for 90 seconds, and not for one that's only slow", () =>
    Effect.gen(function* () {
      const slow = Stream.fromIterable([says("a"), says("b"), done]).pipe(
        Stream.mapEffect((event) => Effect.as(Effect.sleep("80 seconds"), utf8.encode(frame(event))))
      )
      const all = yield* Effect.forkChild(Stream.runCollect(turnEvents(slow)))
      yield* TestClock.adjust("4 minutes")
      expect(yield* Fiber.join(all)).toHaveLength(3)

      const quiet = yield* Effect.forkChild(
        Effect.flip(Stream.runDrain(turnEvents(Stream.concat(bytesOf(frame(says("a"))), Stream.never))))
      )
      yield* TestClock.adjust("89 seconds")
      expect(quiet.pollUnsafe()).toBeUndefined()
      yield* TestClock.adjust("1 second")
      expect(yield* Fiber.join(quiet)).toEqual(lost(0))
    })
  )
})

/** `layerHttp` over one answer, with the requests it made. */
const over = (answer: (request: HttpClientRequest.HttpClientRequest) => Response) => {
  // A browser resolves the app's relative URLs against the page.
  vi.stubGlobal("location", new URL("https://tutor.test/"))
  const requests: Array<HttpClientRequest.HttpClientRequest> = []
  const client = HttpClient.make((asked) =>
    Effect.sync(() => {
      requests.push(asked)
      return HttpClientResponse.fromWeb(asked, answer(asked))
    })
  )
  const layer = HostedTurns.layerHttp.pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)))
  const turn = (asked: TakeTurn) => Stream.unwrap(Effect.map(HostedTurns, (turns) => turns.turn(asked)))
  return { layer, requests, turn }
}

describe("a turn over HTTP", () => {
  it.effect("posts the message, with the session only when there is one", () => {
    const { layer, requests, turn } = over(() => new Response(frame(done)))
    return Effect.gen(function* () {
      expect(yield* Stream.runCollect(turn(request))).toEqual([done])
      yield* Stream.runDrain(turn({ courseId: request.courseId, message: "Again" }))
      const bodies = requests.map(({ body }) =>
        body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(body.body)) : undefined
      )
      expect(requests.map(({ method, url }) => [method, url])).toEqual([
        ["POST", "/api/agent/turn"],
        ["POST", "/api/agent/turn"]
      ])
      expect(bodies).toEqual([
        { courseId: "logic", sessionId: "session-1", message: "Teach me" },
        { courseId: "logic", message: "Again" }
      ])
    }).pipe(Effect.provide(layer))
  })

  for (const status of [401, 404, 429, 501]) {
    it.effect(`says it was refused with ${status}, so the page can say what to do`, () => {
      const { layer, turn } = over(() => Response.json({ error: "no" }, { status }))
      return Effect.gen(function* () {
        expect(yield* Effect.flip(Stream.runDrain(turn(request)))).toEqual(lost(status))
      }).pipe(Effect.provide(layer))
    })
  }

  it.effect("lets go of the connection when nobody listens any more, which stops the tutor", () =>
    Effect.gen(function* () {
      const letGo = yield* Deferred.make<void>()
      const body = new ReadableStream<Uint8Array>({
        start: (controller) => controller.enqueue(utf8.encode(frame(says("a")))),
        cancel: () => {
          Deferred.doneUnsafe(letGo, Effect.void)
        }
      })
      const { layer, turn } = over(() => new Response(body))
      const heard = yield* Deferred.make<void>()
      const listening = turn(request).pipe(
        Stream.runForEach(() => Deferred.succeed(heard, undefined)),
        Effect.provide(layer)
      )
      const fiber = yield* Effect.forkChild(listening)
      yield* Deferred.await(heard)
      yield* Fiber.interrupt(fiber)
      yield* Deferred.await(letGo)
    })
  )
})
