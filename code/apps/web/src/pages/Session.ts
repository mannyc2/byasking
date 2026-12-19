import { row, Span, Text } from "@tutor/design-system"
import { CourseId } from "@tutor/domain"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { SessionFeed } from "../session/SessionFeed.ts"
import { SessionLive } from "../session/SessionLive.ts"
import type { SessionStatus } from "../v3Bridge.ts"
import { Failure, Loading, Page, SkillList } from "./parts.ts"

/** Where the session stands, in one line. */
const standing = (session: SessionStatus | null) =>
  session === null
    ? "No session yet. When your agent starts one for this course, it shows here."
    : session.ended
    ? "This session has ended."
    : `${session.agent} is teaching this course.`

/** Decision 22: a 6 px ink dot that pulses while the page is following the session. */
const LiveDot = (h: Html.H<never>, connecting: boolean) =>
  row(h.span.class("t-live"), { gap: 2 }).attr("data-connecting", connecting ? "" : undefined).children(
    h.span.class("t-live-dot").attr("aria-hidden", "true"),
    Span(h, { role: "small", tone: "muted" }).children(connecting ? "Connecting" : "Live")
  )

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
  head: ({ queries }) => [Head.title(AsyncResult.isSuccess(queries.live) ? queries.live.value.course.title : "Session")],
  view: (h) =>
    AsyncResult.match(h.queries.live, {
      onInitial: () => Page(h, "Session")(LiveDot(h, true), Loading(h, "Loading your session.")),
      onFailure: ({ cause }) =>
        Page(h, "Session")(Failure(h, cause, AppRoute.Session.href({ params: { courseId: h.props.courseId } }))),
      onSuccess: ({ value: { connected, course, session }, waiting }) =>
        Page(h, course.title)(
          (!connected || (session !== null && !session.ended)) && LiveDot(h, waiting || !connected),
          connected && Text(h, { tone: "quiet" }).attr("role", "status").children(standing(session)),
          SkillList(h, course.skills)
        )
    })
})

export const SessionPage = SessionPageNoDeps.pipe(
  Component.provide(SessionLive.layer.pipe(Layer.provide(SessionFeed.layerHttp)))
)
