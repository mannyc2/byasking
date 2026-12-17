import { assert, describe, it } from "@effect/vitest"
import { Effect, Exit, Fiber, Stream } from "effect"
import { TestClock } from "effect/testing"
import { FeedLost, type SessionView } from "../src/session/SessionFeed.ts"
import { follow } from "../src/session/SessionLive.ts"
import { oneBeat } from "./sessionFixture.ts"

const at = (seq: number): SessionView => ({ ...oneBeat, seq })

/**
 * A feed that answers from scripts: one view per connection, and one socket's views per connection, each ending
 * with the way that socket closed. It records how many times the page read the view.
 */
const scripted = (views: Array<SessionView | FeedLost>, sockets: Array<Array<SessionView | FeedLost>>) => {
  let reads = 0
  return {
    reads: () => reads,
    feed: {
      view: (_courseId: string, _afterSeq: number | null) =>
        Effect.suspend(() => {
          reads++
          const next = views.shift() ?? new FeedLost({ status: 404 })
          return next instanceof FeedLost ? Effect.fail(next) : Effect.succeed(next)
        }),
      changes: (_courseId: string) =>
        Stream.suspend(() => {
          const script = sockets.shift() ?? [new FeedLost({ status: 0 })]
          const last = script[script.length - 1]
          const shown = script.filter((s): s is SessionView => !(s instanceof FeedLost))
          return Stream.concat(Stream.fromIterable(shown), last instanceof FeedLost ? Stream.fail(last) : Stream.empty)
        }),
      answer: () => Effect.void
    }
  }
}

const statuses = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) ? exit.cause.reasons.map((r) => (r._tag === "Fail" ? (r.error as FeedLost).status : -1)) : []

describe("the live session feed", () => {
  it.effect("follows the socket, connects again after a drop, and stops when the course is gone", () =>
    Effect.gen(function*() {
      const { reads, feed } = scripted(
        [at(7), at(8)],
        [[at(7), at(8), new FeedLost({ status: 0 })], [at(8), at(9), new FeedLost({ status: 404 })]]
      )
      const fiber = yield* follow(feed, "meno").pipe(Stream.map((v) => v.seq), Stream.runCollect, Effect.forkChild)
      yield* TestClock.adjust("2 seconds")
      const exit = yield* Fiber.await(fiber)
      // The same seq twice shows once. The drop is followed by a second connection a second later.
      assert.strictEqual(reads(), 2)
      assert.deepStrictEqual(statuses(exit), [404])
    }))

  it.effect("shows each new seq once, across connections", () =>
    Effect.gen(function*() {
      const seen: Array<number> = []
      const { feed } = scripted([at(7), at(8)], [[at(7), at(8), new FeedLost({ status: 0 })], [at(8), at(9), new FeedLost({ status: 404 })]])
      const fiber = yield* follow(feed, "meno").pipe(Stream.runForEach((v) => Effect.sync(() => seen.push(v.seq))), Effect.forkChild)
      yield* TestClock.adjust("2 seconds")
      yield* Fiber.await(fiber)
      assert.deepStrictEqual(seen, [7, 8, 9])
    }))

  it.effect("stops at once for a signed-out page", () =>
    Effect.gen(function*() {
      const { reads, feed } = scripted([new FeedLost({ status: 401 })], [])
      const exit = yield* follow(feed, "meno").pipe(Stream.runCollect, Effect.exit)
      assert.strictEqual(reads(), 1)
      assert.deepStrictEqual(statuses(exit), [401])
    }))
})
