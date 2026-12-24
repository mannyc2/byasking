/**
 * How the phone keeps to a session: behind another app the live socket closes,
 * and it opens again, reading what was missed, in front.
 */
import { Native } from "@effect/ui-native"
import { AppState } from "@effect/ui-native/kit"
import { livePath, SessionFeed, SessionLive } from "@tutor/client/stage"
import { Effect, FiberHandle, Layer, Option, Queue, Stream } from "effect"
import { Auth } from "./auth.ts"
import { ApiOrigin } from "./authHttp.ts"

/** True while the app is in front. `inactive` is a passing system sheet, so the socket stays for it. */
export const inFront: Stream.Stream<boolean> = Stream.concat(Stream.fromEffect(AppState.get), AppState.changes).pipe(
  Stream.map((state) => state !== "background"),
  Stream.changes
)

/**
 * `stream` while the app is in front, started again each time it comes back.
 * Going behind interrupts it, which closes its socket.
 */
export const whileInFront = <A, E, R>(stream: Stream.Stream<A, E, R>): Stream.Stream<A, E, R> =>
  Stream.callback<A, E, R>((queue) =>
    Effect.gen(function* () {
      const running = yield* FiberHandle.make<void, never>()
      const feed = Stream.runForEach(stream, (value) => Queue.offer(queue, value)).pipe(
        Effect.catchCause((cause) => Queue.failCause(queue, cause))
      )
      yield* Stream.runForEach(inFront, (front) =>
        front ? FiberHandle.run(running, feed) : FiberHandle.clear(running)
      )
    })
  )

/** The session's I/O. A phone has no cookie: the socket carries the bearer, and says where it was opened from. */
export const SessionFeedLive = SessionFeed.layerSocket(
  Effect.gen(function* () {
    const auth = yield* Auth
    const origin = yield* ApiOrigin
    return (courseId) =>
      Effect.map(auth.bearer, (token) => ({
        url: `${origin.replace(/^http/, "ws")}${livePath(courseId)}`,
        headers: { origin, ...(Option.isSome(token) ? { authorization: `Bearer ${token.value}` } : {}) }
      }))
  })
)

/** The course of the session screen, kept current while the app is in front. */
export const SessionLiveInFront = Layer.unwrap(
  // The phone the screen is on: a query's stream runs apart from the screen, so it's handed the device.
  Effect.map(Native.Device, (device) =>
    SessionLive.layerAround((stream) => whileInFront(stream).pipe(Stream.provideService(Native.Device, device)))
  )
)
