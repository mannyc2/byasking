/**
 * A course as its session goes on. The live socket says when something moved,
 * and the course and its stage are read again. A socket that drops is opened
 * again, waiting longer each time.
 */
import { Duration, Effect, Option, Redacted, Ref, Schema, Stream } from "effect"
import * as Socket from "effect/socket/Socket"
import { Query } from "effect/ui"
import { LiveChange } from "@tutor/core/live"
import { CourseStage } from "@tutor/core/ports/StageStore"
import { CourseView } from "@tutor/core/views"
import { CourseId } from "@tutor/domain"
import { TutorTuiApi } from "./api.ts"
import { Auth } from "./auth.ts"
import { Server } from "./config.ts"
import { ApiFailed, isFinal } from "./http.ts"
import { GetCourse, GetDueReviews, ListCourses } from "./queries.ts"

const decodeChange = Schema.decodeUnknownOption(Schema.fromJsonString(LiveChange))

/** Whether a frame says the course or its stage moved. One it can't read is news from a newer server, not a drop. */
const isMove = (frame: string) =>
  Option.exists(decodeChange(frame), ({ _tag }) => _tag === "ProjectionChanged" || _tag === "DiagramChanged")

const dropped = new ApiFailed({ status: 0 })

/**
 * Word of each change to the course, until the socket drops. The first word comes as the socket opens: the course may
 * have moved while nobody was listening.
 */
const liveChanges = (socket: Socket.Socket): Stream.Stream<void, ApiFailed> =>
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
    Stream.mapError(() => dropped),
    // The server never ends the socket on purpose, so an end is a drop too.
    Stream.concat(Stream.fail(dropped)),
    Stream.scoped
  )

const seen = { course: CourseView, stage: CourseStage }
type Seen = Schema.Struct.Type<typeof seen>

/** A course as its session goes on, and whether the app hears of changes to it yet. */
export const LiveCourse = Schema.Struct({ ...seen, connected: Schema.Boolean })
export type LiveCourse = typeof LiveCourse.Type

/** The wait after this many failures in a row: 1 second, doubling up to 30. */
const pause = (failures: number) => Effect.sleep(Duration.seconds(Math.min(2 ** failures, 30)))

/** Reads until there's an answer, with the last one still showing. */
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

interface Feed<R> {
  readonly read: Effect.Effect<Seen, ApiFailed>
  readonly changes: Stream.Stream<void, ApiFailed, R>
}

/**
 * The course, then the course again once the socket opens and each time it moves. The first read shows it even where
 * sockets are blocked. A drop reads the course too: signed out or gone ends the stream, and anything else shows what
 * was missed before it connects again.
 */
export const follow = <R>({ changes, read }: Feed<R>): Stream.Stream<LiveCourse, ApiFailed, R> =>
  Stream.unwrap(
    Effect.map(Ref.make(0), (drops) => {
      const steady = persist(read)
      const unheard = (now: Seen) => ({ ...now, connected: false })
      const missed = Stream.fromEffect(Effect.andThen(Query.reconnecting, Effect.map(read, unheard))).pipe(
        Stream.catch((error) => (isFinal(error) ? Stream.fail(error) : Stream.empty))
      )
      // Only a socket that opened starts the waits over.
      const wait = Stream.fromEffectDrain(
        Effect.flatMap(
          Ref.getAndUpdate(drops, (n) => n + 1),
          pause
        )
      )
      const live = changes.pipe(
        Stream.tap(() => Ref.set(drops, 0)),
        Stream.mapEffect(() => Effect.map(steady, (now) => ({ ...now, connected: true }))),
        Stream.catch((error) => (isFinal(error) ? Stream.fail(error) : Stream.concat(missed, wait)))
      )
      return Stream.concat(Stream.fromEffect(Effect.map(steady, unheard)), Stream.forever(live))
    })
  )

/** The course on the session screen, kept current by the learner's live socket. */
export class SessionLive extends Query.StreamService<SessionLive>()("tutor/tui/SessionLive", {
  args: { courseId: CourseId },
  success: LiveCourse,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* TutorTuiApi
      const auth = yield* Auth
      const { socketOrigin } = yield* Server
      const sockets = yield* Socket.WebSocketConstructor

      const open = Effect.fnUntraced(function* (courseId: CourseId) {
        const token = yield* auth.token
        return yield* Socket.makeWebSocket(`${socketOrigin}/api/live?course=${encodeURIComponent(courseId)}`, {
          openTimeout: "10 seconds",
          ...(Option.isNone(token) ? {} : { headers: { authorization: `Bearer ${Redacted.value(token.value)}` } })
        }).pipe(Effect.provideService(Socket.WebSocketConstructor, sockets))
      })

      return ({ courseId }) =>
        follow({
          read: Effect.all({ course: api.course(courseId), stage: api.stage(courseId) }, { concurrency: "unbounded" }),
          // The other screens hold what they read before this, so the way back to them reads it again.
          changes: Stream.unwrap(Effect.map(open(courseId), liveChanges)).pipe(
            Stream.tap(() =>
              Effect.all([GetCourse.invalidate({ courseId }), ListCourses.invalidate(), GetDueReviews.invalidate()])
            )
          )
        })
    })
  )
}
