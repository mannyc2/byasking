import { Effect, Schedule, Schema, Stream } from "effect"
import { Query } from "effect/ui"
import { CourseId } from "@tutor/domain"
import { ApiFailed } from "../services/apiClient.ts"
import { CourseView, SessionStatus } from "../v3Bridge.ts"
import { SessionFeed } from "./SessionFeed.ts"

/** A course as its session goes on. Who is teaching isn't known until the socket has connected and said. */
export const LiveCourse = Schema.Struct({
  course: CourseView,
  connected: Schema.Boolean,
  session: Schema.NullOr(SessionStatus)
})
export type LiveCourse = typeof LiveCourse.Type

/** A signed-out page or an unknown course won't fix itself by retrying. */
const isFinal = ({ status }: ApiFailed) => status === 401 || status === 403 || status === 404

/** Keeps the last course showing, marked waiting, and tries again from 1 second up to 30. */
const reconnect = <A>(stream: Stream.Stream<A, ApiFailed>) =>
  stream.pipe(
    Stream.tapError((error) => isFinal(error) ? Effect.void : Query.reconnecting),
    Stream.retry(
      Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")]).pipe(
        Schedule.setInputType<ApiFailed>(),
        Schedule.while(({ input }) => !isFinal(input))
      )
    )
  )

/**
 * The course, then the course again each time its store moves. The first read shows it even where sockets are blocked.
 * A browser can't say why a socket was refused, so a drop reads the course too: 401 for a signed-out page or 404 for a
 * missing course ends the stream, and anything else connects again.
 */
export const follow = (feed: SessionFeed["Service"], courseId: CourseId): Stream.Stream<LiveCourse, ApiFailed> => {
  const read = feed.course(courseId)
  const first = Stream.fromEffect(Effect.map(read, (course) => ({ course, connected: false, session: null })))
  const live = feed.changes(courseId).pipe(
    Stream.mapEffect((session) => Effect.map(read, (course) => ({ course, connected: true, session }))),
    Stream.catch((dropped) =>
      Stream.fromEffect(isFinal(dropped) ? Effect.fail(dropped) : Effect.andThen(read, Effect.fail(dropped)))
    )
  )
  // The wait starts over once a stream has given something, so each part is retried by itself: a page whose sockets
  // are always refused still waits longer each time.
  return Stream.concat(reconnect(first), reconnect(live))
}

/** The course of the session page, kept current by the learner's live socket. */
export class SessionLive extends Query.StreamService<SessionLive>()("tutor/web/SessionLive", {
  args: { courseId: CourseId },
  success: LiveCourse,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(SessionFeed, (feed) => ({ courseId }) => follow(feed, courseId))
  )
}
