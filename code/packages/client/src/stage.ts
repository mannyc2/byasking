/**
 * A course as its session goes on: the course and its stage, word of each change to them, and what the learner sends
 * back. An app says only how it opens the live socket.
 */
import { ApiClient, ApiFailed, asApiFailed } from "@tutor/core/client"
import { LiveChange } from "@tutor/core/live"
import {
  type AnswerSubmitted,
  CourseStage,
  type RemoveOwnNode as OwnNodeOf,
  type SteerSession,
  type SubmitAnswer
} from "@tutor/core/ports/StageStore"
import { CourseView } from "@tutor/core/views"
import { CourseId, EventId, SessionHandle } from "@tutor/domain"
import { AnswerContent, BeatId, NodeId, type OwnNode, type StageSteer, SteerSignal } from "@tutor/domain/beat"
import { Context, Duration, Effect, Layer, Option, Ref, Schema, type Scope, Stream } from "effect"
import * as Socket from "effect/socket/Socket"
import { Command, Query } from "effect/ui"
import { newEventId } from "./ids.ts"
import { GetCourse, GetDueReviews, ListCourses } from "./reads.ts"

const decodeChange = Schema.decodeUnknownOption(Schema.fromJsonString(LiveChange))

/** Whether a frame says the course or its stage moved. One it can't read is news from a newer server, not a drop. */
const isMove = (frame: string) =>
  Option.exists(decodeChange(frame), ({ _tag }) => _tag === "ProjectionChanged" || _tag === "DiagramChanged")

const dropped = new ApiFailed({ status: 0 })

/**
 * Word of each change to the course, until the socket drops, which fails with status 0. The first word comes as the
 * socket opens: the course may have moved while nobody was listening.
 */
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
    Stream.mapError(() => dropped),
    // The server never ends the socket on purpose, so an end is a drop too.
    Stream.concat(Stream.fail(dropped)),
    Stream.scoped
  )

/** The path of a course's live socket on the API's origin. */
export const livePath = (courseId: string) => `/api/live?course=${encodeURIComponent(courseId)}`

/** The session's I/O. */
export class SessionFeed extends Context.Service<
  SessionFeed,
  {
    readonly course: (courseId: CourseId) => Effect.Effect<CourseView, ApiFailed>
    readonly stage: (courseId: CourseId) => Effect.Effect<CourseStage, ApiFailed>
    /** Gives a value when the socket opens and each time the course or its stage moves. */
    readonly changes: (courseId: CourseId) => Stream.Stream<void, ApiFailed>
    readonly answer: (answer: SubmitAnswer) => Effect.Effect<AnswerSubmitted, ApiFailed>
    readonly steer: (steer: SteerSession) => Effect.Effect<StageSteer, ApiFailed>
    readonly removeOwnNode: (node: OwnNodeOf) => Effect.Effect<OwnNode, ApiFailed>
  }
>()("@tutor/client/stage/SessionFeed") {
  /** The feed, with the address and headers of the app's own socket. */
  static readonly layerSocket = <E, R>(
    dial: Effect.Effect<
      (courseId: CourseId) => Effect.Effect<{ readonly url: string; readonly headers?: Record<string, string> }>,
      E,
      R
    >
  ) =>
    Layer.effect(
      SessionFeed,
      Effect.gen(function* () {
        const { read, write } = yield* ApiClient
        const sockets = yield* Socket.WebSocketConstructor
        const addressOf = yield* dial
        const open = Effect.fnUntraced(function* (
          courseId: CourseId
        ): Effect.fn.Return<Socket.Socket, never, Scope.Scope> {
          const { url, ...headers } = yield* addressOf(courseId)
          return yield* Socket.makeWebSocket(url, { openTimeout: "10 seconds", ...headers }).pipe(
            Effect.provideService(Socket.WebSocketConstructor, sockets)
          )
        })
        return {
          course: (courseId) => asApiFailed(read.get_course({ params: { courseId } })),
          stage: (courseId) => asApiFailed(read.get_stage({ params: { courseId } })),
          changes: (courseId) => Stream.scoped(Stream.unwrap(Effect.map(open(courseId), liveChanges))),
          answer: ({ sessionId, ...payload }) => asApiFailed(write.submit_answer({ params: { sessionId }, payload })),
          steer: ({ sessionId, ...payload }) => asApiFailed(write.steer_session({ params: { sessionId }, payload })),
          removeOwnNode: (params) => asApiFailed(write.remove_own_node({ params }))
        }
      })
    )
}

const seen = { course: CourseView, stage: CourseStage }
/** What one read brings: the course, and what its session has on the stage. */
type Seen = Schema.Struct.Type<typeof seen>

/** A course as its session goes on, and whether the app hears of changes to it yet. */
export const LiveCourse = Schema.Struct({ ...seen, connected: Schema.Boolean })
export type LiveCourse = typeof LiveCourse.Type

/** A signed-out app or an unknown course won't fix itself by trying again. */
export const isFinal = ({ status }: ApiFailed) => status === 401 || status === 403 || status === 404

/** Ends once the network is back. Never, while it never went. */
const backOnline = Effect.flatMap(Query.Connectivity, (network) =>
  Effect.callback<void>((resume) => {
    const stop = network.subscribe((online) => {
      if (online) resume(Effect.void)
    })
    return Effect.sync(stop)
  })
)

/** The wait after this many failures in a row: 1 second, doubling up to 30. */
export const waitAfter = (failures: number) => Duration.seconds(Math.min(2 ** failures, 30))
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
interface Feed<R> extends Pick<SessionFeed["Service"], "course" | "stage"> {
  readonly changes: (courseId: CourseId) => Stream.Stream<void, ApiFailed, R>
}

/**
 * The course, then the course again once the socket opens and each time its store moves. The first read shows it even
 * where sockets are blocked. A read that fails is tried again by itself, so it never costs a socket that works.
 *
 * A browser can't say why a socket was refused, so a drop reads the course too: signed out or missing ends the stream.
 * Any other answer shows what was missed, and then it connects again.
 */
export const follow = <R = never>(feed: Feed<R>, courseId: CourseId): Stream.Stream<LiveCourse, ApiFailed, R> =>
  Stream.unwrap(
    Effect.map(Ref.make(0), (drops) => {
      const read = Effect.all({ course: feed.course(courseId), stage: feed.stage(courseId) }, { concurrency: 2 })
      const steady = persist(read)
      const unheard = (now: Seen) => ({ ...now, connected: false })
      const missed = Stream.fromEffect(Effect.andThen(Query.reconnecting, Effect.map(read, unheard))).pipe(
        Stream.catch((error) => (isFinal(error) ? Stream.fail(error) : Stream.empty))
      )
      // Only a socket that opened starts the waits over. What a drop reads doesn't, so an app whose sockets are always
      // refused still waits longer each time.
      const wait = Stream.fromEffectDrain(
        Effect.flatMap(
          Ref.getAndUpdate(drops, (n) => n + 1),
          pause
        )
      )
      const live = feed.changes(courseId).pipe(
        Stream.tap(() => Ref.set(drops, 0)),
        Stream.mapEffect(() => Effect.map(steady, (now) => ({ ...now, connected: true }))),
        Stream.catch((error) => (isFinal(error) ? Stream.fail(error) : Stream.concat(missed, wait)))
      )
      return Stream.concat(Stream.fromEffect(Effect.map(steady, unheard)), Stream.forever(live))
    })
  )

/** The course of the session screen, kept current by the learner's live socket. */
export class SessionLive extends Query.StreamService<SessionLive>()("tutor/SessionLive", {
  args: { courseId: CourseId },
  success: LiveCourse,
  error: ApiFailed
}) {
  /** `around` is the app's own say in when to listen, such as only while it's in front. */
  static readonly layerAround = (
    around: <R>(stream: Stream.Stream<LiveCourse, ApiFailed, R>) => Stream.Stream<LiveCourse, ApiFailed, R>
  ) =>
    this.toLayer(
      Effect.map(SessionFeed, (feed) => {
        // The other screens hold what they read before this, so the way back to them reads it again.
        const changes = (courseId: CourseId) =>
          Stream.tap(feed.changes(courseId), () =>
            Effect.all([GetCourse.invalidate({ courseId }), ListCourses.invalidate(), GetDueReviews.invalidate()], {
              concurrency: 1
            })
          )
        return ({ courseId }) => around(follow({ course: feed.course, stage: feed.stage, changes }, courseId))
      })
    )
  static readonly layer = this.layerAround((stream) => stream)
}

/** An answer that didn't arrive, or that may have. Sent again under the same id, it counts once. */
export class AnswerNotSent extends Schema.TaggedError<AnswerNotSent, { readonly brand: unique symbol }>()(
  "AnswerNotSent",
  { eventId: EventId, status: Schema.Int }
) {}

/** What an answer is sent with. */
export const answerArgs = {
  sessionId: SessionHandle,
  beatId: BeatId,
  content: AnswerContent,
  /** The id of a try that failed, to send the same answer again. `null` for a new one. */
  again: Schema.NullOr(EventId)
}

export class SendAnswer extends Command.Service<SendAnswer>()("tutor/SendAnswer", {
  args: answerArgs,
  success: Schema.Void,
  error: AnswerNotSent
}) {
  static readonly layer = this.toLayer(
    Effect.map(SessionFeed, (feed) =>
      Effect.fnUntraced(function* ({ again, content, ...of }) {
        const eventId = again ?? (yield* newEventId)
        yield* Effect.mapError(
          feed.answer({ eventId, ...of, ...content }),
          ({ status }) => new AnswerNotSent({ eventId, status })
        )
      })
    )
  )
}

export class SendSteer extends Command.Service<SendSteer>()("tutor/SendSteer", {
  args: { sessionId: SessionHandle, signal: SteerSignal },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(Effect.map(SessionFeed, (feed) => (steer) => Effect.asVoid(feed.steer(steer))))
}

/** Takes one of the learner's own nodes off the map. The stage says so once it has. */
export class RemoveOwnNode extends Command.Service<RemoveOwnNode>()("tutor/RemoveOwnNode", {
  args: { sessionId: SessionHandle, nodeId: NodeId },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(SessionFeed, (feed) => (node) => Effect.asVoid(feed.removeOwnNode(node)))
  )
}
