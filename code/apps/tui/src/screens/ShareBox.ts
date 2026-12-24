/**
 * Who can learn from one of the learner's own courses. Private and link only take effect at once. Public asks whether
 * they may share the texts they uploaded, then asks once more before it's listed.
 */
import { OpenTui } from "@effect/ui-opentui"
import { type SharedCourse, Visibility } from "@tutor/core/capabilities/catalogue"
import type { CourseDetails } from "@tutor/core/capabilities/coursePages"
import { ApiFailed } from "@tutor/core/client"
import { CourseId } from "@tutor/domain"
import { ShareCourseState } from "@tutor/ui/corpus/logic"
import { ShareCourse } from "@tutor/ui/corpus/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, UiSchema } from "effect/ui"
import { copyText } from "../clipboard.ts"
import { ListSources } from "../queries.ts"
import { GetSite } from "../settings.ts"
import { cannotManage } from "@tutor/client/api"
import { GetSharedCourse, PublishCourse } from "@tutor/client/courses"
import { statusOf } from "@tutor/client/failures"

const Message = UiSchema.TaggedEnum({
  Picked: { visibility: Visibility },
  ToggledRights: { mayShare: Schema.Boolean },
  PressedPublish: {},
  PressedConfirm: {},
  PressedClose: {},
  Published: { visibility: Visibility },
  Failed: { error: ApiFailed },
  PressedCopy: {},
  Copied: {},
  CopyFaded: {}
})

/** On the way to public, over what the server has. */
const Going = Schema.Literals(["asking", "publishing"])

const Fade = Command.make("FadeShareCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2 seconds"), Message.CopyFaded())
)

const NOT_RIGHTS = "A public course needs your word that you may share the texts you uploaded."

const whyNot = (error: ApiFailed) =>
  cannotManage(error)
    ? "This terminal's sign-in can't share a course. Share it on the website."
    : error.status === 403
      ? "Only the course's owner can share it."
      : "It didn't save. Try again."

/** The course as the catalogue has it. Null for one that was never shared, and nothing until it's read. */
const listed = (read: AsyncResult.AsyncResult<CourseDetails, ApiFailed>): SharedCourse | null | undefined =>
  AsyncResult.isFailure(read) && statusOf(read.cause) === 404
    ? null
    : Option.getOrUndefined(AsyncResult.value(read))?.course

const stateOf = (
  {
    going,
    published,
    rejected
  }: { readonly going: typeof Going.Type | null; readonly published: Visibility | null; readonly rejected: boolean },
  server: Visibility | null
): ShareCourseState => {
  if (going === "publishing") return ShareCourseState.Publishing()
  if (rejected) return ShareCourseState.Rejected({ reason: NOT_RIGHTS })
  if (going === "asking") return ShareCourseState.NeedsRightsAnswer()
  const visibility = published ?? server ?? "private"
  return visibility === "public"
    ? ShareCourseState.Public()
    : visibility === "link"
      ? ShareCourseState.LinkOnly()
      : ShareCourseState.Private()
}

const ShareBoxDefinition = OpenTui.component({
  name: "ShareBox",
  props: Schema.Struct({ courseId: CourseId, title: Schema.String }),
  model: Schema.Struct({
    going: Schema.NullOr(Going),
    /** What the server last agreed to, until a read of it says so too. */
    published: Schema.NullOr(Visibility),
    rejected: Schema.Boolean,
    mayShare: Schema.Boolean,
    confirming: Schema.Boolean,
    copied: Schema.Boolean,
    error: Schema.NullOr(Schema.String)
  }),
  message: Message,
  queries: {
    shared: { query: GetSharedCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    sources: { query: ListSources, args: ({ props }) => ({ courseId: props.courseId }) },
    site: { query: GetSite, args: () => ({}) }
  }
})

const publish = (courseId: CourseId, visibility: Visibility, rightsConfirmed: boolean) =>
  PublishCourse.make({ courseId, visibility, rightsConfirmed }).pipe(
    Command.match({
      onSuccess: (course) => Message.Published({ visibility: course.visibility }),
      onFailure: (error) => Message.Failed({ error })
    })
  )

export const ShareBox = ShareBoxDefinition.make({
  init: () => ({
    going: null,
    published: null,
    rejected: false,
    mayShare: false,
    confirming: false,
    copied: false,
    error: null
  }),
  update: {
    Picked: ($, { visibility }) => {
      if ($.model.going === "publishing") return $.model
      const fresh = { rejected: false, error: null, confirming: false }
      if (visibility === "public") return $.evolve({ ...fresh, going: "asking" })
      return $.evolve({ ...fresh, going: "publishing" }).run(publish($.props.courseId, visibility, $.model.mayShare))
    },
    ToggledRights: ($, { mayShare }) => $.evolve({ mayShare, rejected: false }),
    PressedPublish: ($) => $.evolve({ confirming: true, error: null }),
    PressedClose: ($) => $.evolve({ confirming: false }),
    PressedConfirm: ($) => {
      const uploads = Option.getOrElse(AsyncResult.value($.queries.sources), () => [])
      return $.evolve({ confirming: false, going: "publishing" }).run(
        publish($.props.courseId, "public", uploads.length === 0 || $.model.mayShare)
      )
    },
    Published: ($, { visibility }) => $.evolve({ going: null, published: visibility, rejected: false }),
    Failed: ($, { error }) =>
      error.reason === "RightsNotConfirmed"
        ? $.evolve({ going: "asking", rejected: true })
        : $.evolve({ going: null, error: whyNot(error) }),
    PressedCopy: ($) =>
      Option.match(AsyncResult.value($.queries.site), {
        onNone: () => $.model,
        onSome: (origin) => $.run(copyText(`${origin}/courses/${$.props.courseId}`, Message.Copied()))
      }),
    Copied: ($) => $.evolve({ copied: true }).run(Fade.make()),
    CopyFaded: ($) => $.evolve({ copied: false })
  },
  view: (h, model) => {
    const { courseId, title } = h.props
    const shared = listed(h.queries.shared)
    // Someone else's course, as the catalogue has it, is theirs to share.
    if (shared === undefined || shared?.mine === false) return h.box
    const origin = Option.getOrElse(AsyncResult.value(h.queries.site), () => "")
    return ShareCourse(h, {
      key: "share",
      course: title,
      state: stateOf(model, shared?.visibility ?? null),
      link: `${origin}/courses/${courseId}`,
      copied: model.copied,
      uploads: Option.getOrElse(AsyncResult.value(h.queries.sources), () => []).map((source) => source.title),
      mayShare: model.mayShare,
      confirming: model.confirming,
      error: model.error ?? undefined,
      onPick: (visibility) => Message.Picked({ visibility }),
      onCopy: Message.PressedCopy(),
      onRights: (mayShare) => Message.ToggledRights({ mayShare }),
      onPublish: Message.PressedPublish(),
      onConfirm: Message.PressedConfirm(),
      onClose: Message.PressedClose()
    })
  }
})
