import { Text } from "@tutor/design-system/web"
import { type Agent, CourseId } from "@tutor/domain"
import { agentNames } from "@tutor/ui/logic"
import { LiveDot } from "@tutor/ui/web"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { SessionFeed } from "../session/SessionFeed.ts"
import { SessionLive } from "../session/SessionLive.ts"
import { Failure, Loading, Page, SkillList } from "./parts.ts"

/** Where the session stands, in one line. */
const standing = (agent: Agent | null) =>
  agent === null
    ? "No session right now. Ask your agent to teach this course, and it shows here."
    : `${agentNames[agent]} is teaching this course.`

/** Whether the page hears of the session as it goes on. */
const dot = (connecting: boolean) => ({ words: connecting ? "Connecting" : "Live", connecting })

/** One course while its session goes on. The skills move as the tutor records each check. */
export const SessionPageNoDeps = Html.component({
  name: "SessionPage",
  props: Schema.Struct({ courseId: CourseId }),
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({}),
  queries: { live: { query: SessionLive, args: ({ props }) => ({ courseId: props.courseId }) } }
}).make({
  init: () => ({}),
  update: {},
  head: ({ queries }) => [
    Head.title(AsyncResult.isSuccess(queries.live) ? queries.live.value.course.title : "Session")
  ],
  view: (h) =>
    AsyncResult.match(h.queries.live, {
      onInitial: () => Page(h, "Session")(LiveDot(h, dot(true)), Loading(h, "Loading your session.")),
      onFailure: ({ cause }) =>
        Page(
          h,
          "Session"
        )(
          Failure(h, {
            cause,
            what: "this session",
            returnTo: AppRoute.Session.href({ params: { courseId: h.props.courseId } })
          })
        ),
      onSuccess: ({ value: { connected, course }, waiting }) =>
        Page(h, course.title)(
          // With nobody teaching there is nothing live to show, but a socket on its way back still says so.
          (waiting || !connected || course.activeAgent !== null) && LiveDot(h, dot(waiting || !connected)),
          Text(h, { tone: "quiet" }).attr("role", "status").children(standing(course.activeAgent)),
          SkillList(h, course.skills)
        )
    })
})

export const SessionPage = SessionPageNoDeps.pipe(
  Component.provide(SessionLive.layer.pipe(Layer.provide(SessionFeed.layerHttp)))
)
