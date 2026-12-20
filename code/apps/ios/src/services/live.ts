/**
 * A course as its session goes on. The course and its stage are read, then
 * read again each time the live socket says they moved. A dropped socket
 * reads what was missed and connects again after a wait that doubles up to
 * 30 seconds, or at once when the network is back. Behind another app the
 * socket closes, and it opens again, reading what was missed, in front.
 */
import { Native } from "@effect/ui-native"
import { AppState } from "@effect/ui-native/kit"
import { LiveChange } from "@tutor/core/live"
import { CourseStage } from "@tutor/core/ports/StageStore"
import { CourseView } from "@tutor/core/views"
import { CourseId } from "@tutor/domain"
import { Duration, Effect, FiberHandle, Option, Queue, Ref, Schema, Stream } from "effect"
import * as Socket from "effect/socket/Socket"
import { Query } from "effect/ui"
import { ApiFailed } from "./api.ts"
import { Auth } from "./auth.ts"
import { ApiOrigin } from "./authHttp.ts"
import { GetCourse, GetDueReviews, ListCourses } from "./queries.ts"
import { SessionFeed } from "./stage.ts"

const seen = { course: CourseView, stage: CourseStage }
type Seen = Schema.Struct.Type<typeof seen>

/** A course as its session goes on, and whether the app hears of changes to it yet. */
export const LiveCourse = Schema.Struct({ ...seen, connected: Schema.Boolean })
export type LiveCourse = typeof LiveCourse.Type

/** The socket's address on the API's origin: `wss://…/api/live?course=logic`. */
export const liveUrl = (origin: string, courseId: string) =>
  `${origin.replace(/^http/, "ws")}/api/live?course=${encodeURIComponent(courseId)}`

/** The longest wait between tries, in seconds. */
export const MOST_WAIT = 30

/** The wait after this many failures in a row: 1 second, doubling up to 30. */
export const waitAfter = (failures: number) => Duration.seconds(Math.min(2 ** failures, MOST_WAIT))

/** Signed out or not there won't fix itself by trying again. */
const isFinal = ({ status }: ApiFailed) => status === 401 || status === 403 || status === 404

/** Ends once the network is back. Never, while it never went. */
const backOnline = Effect.flatMap(Query.Connectivity, (network) =>
  Effect.callback<void>((resume) => {
    const stop = network.subscribe((online) => {
      if (online) resume(Effect.void)
    })
    return Effect.sync(stop)
  })
)

const pause = (failures: number) => Effect.raceFirst(Effect.sleep(waitAfter(failures)), backOnline)

/** Reads until there's an answer, with the last course still showing, marked waiting. */
const persist = (read: Effect.Effect<Seen, ApiFailed>, failures = 0): Effect.Effect<Seen, ApiFailed> =>
  Effect.catchIf(
    read,
    (error) => !isFinal(error),
    () =>
      Query.reconnecting.pipe(
        Effect.andThen(pause(failures)),
        Effect.andThen(Effect.suspend(() => persist(read, failures + 1)))
      )
  )

/** Where the course and its stage are read from, and what says they moved. */
export interface Feed<R> {
  readonly course: (courseId: CourseId) => Effect.Effect<CourseView, ApiFailed>
  readonly stage: (courseId: CourseId) => Effect.Effect<CourseStage, ApiFailed>
  readonly changes: (courseId: CourseId) => Stream.Stream<void, ApiFailed, R>
}

/**
 * The course, then the course again once the socket opens and each time it
 * moves. A drop reads it too: 401 or 404 ends the stream, anything else shows
 * what was missed, waits, and connects again. Only a socket that opened
 * starts the waits over.
 */
export const follow = <R = never>(feed: Feed<R>, courseId: CourseId): Stream.Stream<LiveCourse, ApiFailed, R> =>
  Stream.unwrap(
    Effect.map(Ref.make(0), (drops) => {
      const read = Effect.all({ course: feed.course(courseId), stage: feed.stage(courseId) }, { concurrency: 2 })
      const steady = persist(read)
      const first = Stream.fromEffect(Effect.map(steady, (now) => ({ ...now, connected: false })))
      const missed = Stream.fromEffect(
        Effect.andThen(
          Query.reconnecting,
          Effect.map(read, (now) => ({ ...now, connected: false }))
        )
      ).pipe(Stream.catch((error) => (isFinal(error) ? Stream.fail(error) : Stream.empty)))
      const wait = Stream.fromEffectDrain(
        Effect.flatMap(
          Ref.getAndUpdate(drops, (n) => n + 1),
          pause
        )
      )
      const live = feed.changes(courseId).pipe(
        Stream.tap(() => Ref.set(drops, 0)),
        Stream.mapEffect(() => Effect.map(steady, (now) => ({ ...now, connected: true }))),
        Stream.catch((dropped) => (isFinal(dropped) ? Stream.fail(dropped) : Stream.concat(missed, wait)))
      )
      return Stream.concat(first, Stream.forever(live))
    })
  )

const decodeChange = Schema.decodeUnknownOption(Schema.fromJsonString(LiveChange))

/** A frame that says the course or its stage moved. One it can't read is news from a newer server, not a drop. */
const isMove = (frame: string) =>
  Option.exists(decodeChange(frame), ({ _tag }) => _tag === "ProjectionChanged" || _tag === "DiagramChanged")

/** Word of each change, until the socket drops, which fails with status 0. The first comes as it opens. */
export const liveChanges = (socket: Socket.Socket): Stream.Stream<void, ApiFailed> =>
  Stream.unwrap(
    Effect.map(Socket.readerString(socket), (pull) =>
      Stream.concat(
        Stream.succeed(undefined),
        Stream.fromPull(Effect.succeed(pull)).pipe(
          Stream.filter(isMove),
          Stream.map(() => undefined)
        )
      )
    )
  ).pipe(
    Stream.mapError(() => new ApiFailed({ status: 0 })),
    // The server never ends the socket on purpose, so an end is a drop too.
    Stream.concat(Stream.fail(new ApiFailed({ status: 0 }))),
    Stream.scoped
  )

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

/** The course of the session screen, kept current by the live socket. */
export class SessionLive extends Query.StreamService<SessionLive>()("tutor/ios/SessionLive", {
  args: { courseId: CourseId },
  success: LiveCourse,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const feed = yield* SessionFeed
      const auth = yield* Auth
      const sockets = yield* Socket.WebSocketConstructor
      const origin = yield* ApiOrigin
      // The phone the screen is on: a query's stream runs apart from the screen, so it's handed the device.
      const device = yield* Native.Device
      // A phone has no cookie: the socket carries the bearer, and says where it was opened from.
      const open = (courseId: CourseId) =>
        Effect.flatMap(auth.bearer, (token) =>
          Socket.makeWebSocket(liveUrl(origin, courseId), {
            openTimeout: "10 seconds",
            headers: { origin, ...(Option.isSome(token) ? { authorization: `Bearer ${token.value}` } : {}) }
          })
        ).pipe(Effect.provideService(Socket.WebSocketConstructor, sockets))
      return ({ courseId }) => {
        // The other screens hold what they read before this, so the way back to them reads it again.
        const changes = (id: CourseId) =>
          Stream.unwrap(Effect.map(open(id), liveChanges)).pipe(
            Stream.tap(() =>
              Effect.all([GetCourse.invalidate({ courseId: id }), ListCourses.invalidate(), GetDueReviews.invalidate()])
            )
          )
        return whileInFront(follow({ course: feed.course, stage: feed.stage, changes }, courseId)).pipe(
          Stream.provideService(Native.Device, device)
        )
      }
    })
  )
}
