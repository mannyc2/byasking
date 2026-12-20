import { Duration, Effect, Ref, Schema, Stream } from "effect"
import { Query } from "effect/ui"
import { CourseStage } from "@tutor/core/ports/StageStore"
import { CourseView } from "@tutor/core/views"
import { CourseId } from "@tutor/domain"
import { ApiFailed } from "../services/apiClient.ts"
import { GetCourse, GetDueReviews, ListCourses } from "../services/queries.ts"
import { SessionFeed } from "./SessionFeed.ts"

const seen = { course: CourseView, stage: CourseStage }
/** What one read brings: the course, and what its session has on the stage. */
type Seen = Schema.Struct.Type<typeof seen>

/** A course as its session goes on, and whether the page hears of changes to it yet. */
export const LiveCourse = Schema.Struct({ ...seen, connected: Schema.Boolean })
export type LiveCourse = typeof LiveCourse.Type

/** A signed-out page or an unknown course won't fix itself by retrying. */
const isFinal = ({ status }: ApiFailed) => status === 401 || status === 403 || status === 404

/** Ends on the host's `online` event. A page that never lost the network waits forever. */
const backOnline = Effect.flatMap(Query.Connectivity, (network) =>
  Effect.callback<void>((resume) => {
    const stop = network.subscribe((online) => {
      if (online) resume(Effect.void)
    })
    return Effect.sync(stop)
  })
)

/** The wait after this many failures in a row: 1 second, doubling up to 30, or until the network is back. */
const pause = (failures: number) =>
  Effect.raceFirst(Effect.sleep(Duration.seconds(Math.min(2 ** failures, 30))), backOnline)

/** Reads until there is an answer, with the last course still showing, marked waiting. */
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

/** Where the course and its stage are read from, and what says they moved. `SessionFeed` is the real one. */
interface Feed<R> extends Pick<SessionFeed["Service"], "course" | "stage"> {
  readonly changes: (courseId: CourseId) => Stream.Stream<void, ApiFailed, R>
}

/**
 * The course, then the course again once the socket opens and each time its store moves. The first read shows it even
 * where sockets are blocked. A read that fails is tried again by itself, so it never costs a socket that works.
 *
 * A browser can't say why a socket was refused, so a drop reads the course too: 401 for a signed-out page or 404 for a
 * missing course ends the stream. Any other answer shows what the page missed, and then it connects again.
 */
export const follow = <R = never>(feed: Feed<R>, courseId: CourseId): Stream.Stream<LiveCourse, ApiFailed, R> =>
  Stream.unwrap(
    Effect.map(Ref.make(0), (drops) => {
      const read = Effect.all(
        { course: feed.course(courseId), stage: feed.stage(courseId) },
        { concurrency: "unbounded" }
      )
      const steady = persist(read)
      const first = Stream.fromEffect(Effect.map(steady, (now) => ({ ...now, connected: false })))
      const missed = Stream.fromEffect(
        Effect.andThen(
          Query.reconnecting,
          Effect.map(read, (now) => ({ ...now, connected: false }))
        )
      ).pipe(Stream.catch((error) => (isFinal(error) ? Stream.fail(error) : Stream.empty)))
      // Only a socket that opened starts the waits over. What a drop reads doesn't, so a page whose sockets are always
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
        Stream.catch((dropped) => (isFinal(dropped) ? Stream.fail(dropped) : Stream.concat(missed, wait)))
      )
      return Stream.concat(first, Stream.forever(live))
    })
  )

/** The course of the session page, kept current by the learner's live socket. */
export class SessionLive extends Query.StreamService<SessionLive>()("tutor/web/SessionLive", {
  args: { courseId: CourseId },
  success: LiveCourse,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(SessionFeed, (feed) => {
      // The other pages hold what they read before this, so the way back to them reads it again.
      const changes = (courseId: CourseId) =>
        Stream.tap(feed.changes(courseId), () =>
          Effect.all([GetCourse.invalidate({ courseId }), ListCourses.invalidate(), GetDueReviews.invalidate()])
        )
      return ({ courseId }) => follow({ course: feed.course, stage: feed.stage, changes }, courseId)
    })
  )
}
