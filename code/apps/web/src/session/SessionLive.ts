import { Effect, Schedule, Schema, Stream } from "effect"
import { Query } from "effect/ui"
import { FeedLost, SessionFeed, SessionView } from "./SessionFeed.ts"

/** A signed-out page or an unknown course won't fix itself by retrying. */
const gaveUp = (e: FeedLost) => e.status === 401 || e.status === 403 || e.status === 404

/** The views of one course, each time its `seq` moves. Exported for tests. */
export const follow = (feed: SessionFeed["Service"], courseId: string): Stream.Stream<SessionView, FeedLost> => {
  let seen: number | null = null
  // Each connection reads the view once, which also tells a signed-out page or a missing course apart from a
  // drop, then follows the live socket. A drop keeps the last view showing, marked waiting, and connects again
  // from 1 second up to 30. A sign-in that ran out or a missing course ends the stream with the failure.
  const connect = Stream.unwrap(Effect.map(feed.view(courseId, null), (first) => Stream.concat(Stream.succeed(first), feed.changes(courseId))))
  return connect.pipe(
    Stream.map((view): Step => ({ _tag: "View", view })),
    Stream.catchIf(gaveUp, (error) => Stream.succeed<Step>({ _tag: "GaveUp", error })),
    Stream.tapError(() => Query.reconnecting),
    Stream.retry(Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")])),
    Stream.flatMap((step) => (step._tag === "GaveUp" ? Stream.fail(step.error) : Stream.succeed(step.view))),
    Stream.filter((view) => {
      const changed = seen === null || view.seq !== seen
      seen = view.seq
      return changed
    })
  )
}

type Step = { readonly _tag: "View"; readonly view: SessionView } | { readonly _tag: "GaveUp"; readonly error: FeedLost }

/**
 * The course's session as the store sees it, kept current by the live socket: the learner's object sends the
 * course's view each time the store moves. A dropped socket keeps the last view showing, marked waiting, and
 * connects again from 1 second up to 30.
 */
export class SessionLive extends Query.StreamService<SessionLive>()("tutor/web/SessionLive", {
  args: { courseId: Schema.String },
  success: SessionView,
  error: FeedLost
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const feed = yield* SessionFeed
    return ({ courseId }) => follow(feed, courseId)
  }))
}
