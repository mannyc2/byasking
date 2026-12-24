/**
 * Sharing a course, in one dialog: who can open it, its link, and what's new since the version learners have. The course
 * page and the studio both open it.
 */
import {
  lastShared,
  RIGHTS_MISSING,
  RIGHTS_WORDS,
  shareAction,
  shareUrl,
  skillChanges,
  sourcesSince,
  summaryOf,
  visibilityChoices
} from "./share.logic.ts"
import { Visibility } from "@tutor/core/capabilities/catalogue"
import type { CourseDetails, SourceList } from "@tutor/core/capabilities/coursePages"
import type { CourseView, SkillView } from "@tutor/core/views"
import { Checkbox, ChoiceGroup, Dialog, Pressable, Skeleton, Stack, Text } from "@tutor/design-system/web"
import { CourseId, type SkillSeed } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ListSources } from "./api.ts"
import { copyText } from "../services/clipboard.ts"
import { CatalogueLive, GetSharedCourse, PublishCourse } from "@tutor/client/courses"
import { GetCourse } from "@tutor/client/reads"
import { AppRoute } from "../routes.ts"
import { ReadsLive } from "../services/live.ts"

const State = UiSchema.TaggedEnum({
  Idle: {},
  Sharing: {},
  /** It went through. The dialog stays, since the link is the next thing wanted. */
  Shared: { visibility: Visibility },
  Refused: { words: Schema.String }
})

const ShareModel = Schema.Struct({
  /** Null until the owner picks: what the course is shared as now. */
  picked: Schema.NullOr(Visibility),
  rights: Schema.Boolean,
  state: State,
  copy: Schema.Literals(["idle", "copied", "failed"])
})
type ShareModel = typeof ShareModel.Type

const ShareMessage = UiSchema.TaggedEnum({
  Picked: { value: Visibility },
  ToggledRights: { checked: Schema.Boolean },
  PressedShare: {},
  Shared: { visibility: Visibility },
  FailedShare: { status: Schema.Int },
  PressedCopy: {},
  Copied: {},
  FailedCopy: {},
  PressedClose: {}
})
type ShareMessage = typeof ShareMessage.Type
type H = Html.H<ShareMessage>

const ShareEvents = UiSchema.TaggedEnum({ Closed: {} })

/** Why the server didn't share it, from its status. */
export const shareFailureWords = (status: number): string => {
  switch (status) {
    case 0:
      return "The tutor couldn't be reached. Nothing was shared. Try again."
    case 403:
      return "Only the course's owner can share it."
    default:
      return "It wasn't shared. Try again in a minute."
  }
}

/** The course's address, whole, to the clipboard. */
const CopyLink = Command.make("CopyCourseLink", { args: { path: Schema.String }, mode: "switch" }, ({ path }) =>
  copyText(shareUrl(globalThis.location.origin, path)).pipe(
    Effect.match({ onSuccess: () => ShareMessage.Copied(), onFailure: () => ShareMessage.FailedCopy() })
  )
)

/** The address a shared course opens at, which the Courses page reads to offer it. */
const sharePath = (courseId: CourseId) => AppRoute.Courses.href({ search: { start: courseId } })

/** What the page knows of the course: who can open it, and what's new since they could. */
interface Standing {
  readonly now: Visibility
  readonly changes: ReadonlyArray<string>
}

type Read<A> = AsyncResult.AsyncResult<A, unknown>
interface Reads {
  readonly course: Read<CourseView>
  readonly details: Read<CourseDetails>
  readonly sources: Read<SourceList>
}

const seedOf = ({ name, prerequisites, skillId }: SkillView): SkillSeed => ({ id: skillId, name, prerequisites })

/** Null until the reads are in. A course that was never shared isn't in the catalogue, which answers that it's unknown. */
const standingOf = ({ state }: ShareModel, { course, details, sources }: Reads): Standing | null => {
  const shared = state._tag === "Shared" ? state.visibility : null
  if (AsyncResult.isFailure(details)) return { now: shared ?? "private", changes: [] }
  if (!AsyncResult.isSuccess(details)) return null
  const { course: listed, versions } = details.value
  const since = lastShared(versions)
  const skills = AsyncResult.isSuccess(course) ? course.value.skills.map(seedOf) : listed.skills
  const texts = AsyncResult.isSuccess(sources) ? sources.value.sources : []
  const changes = since === null ? [] : [...skillChanges(listed.skills, skills), ...sourcesSince(texts, since)]
  return { now: shared ?? listed.visibility, changes }
}

const MOST_CHANGES = 5

/** What people who join from now on get that the ones already learning don't. */
const News = (h: H, changes: ReadonlyArray<string>) =>
  Stack(h, { gap: 1 })
    .class("w-share-news")
    .children(
      Text(h, { role: "label" }).children("New since you last shared it"),
      h.ul.children(
        changes.slice(0, MOST_CHANGES).map((change) => h.li.key(change).children(change)),
        changes.length > MOST_CHANGES && h.li.children(`And ${changes.length - MOST_CHANGES} more.`)
      ),
      Text(h, { role: "small", tone: "quiet" }).children("People already learning it keep the version they have.")
    )

const copyWords = { idle: "Copy link", copied: "Copied", failed: "Couldn't copy" } as const

const LinkRow = (h: H, courseId: CourseId, copy: ShareModel["copy"]) =>
  h.div
    .class("w-share-link")
    .children(
      h.span.class("w-share-address").children(sharePath(courseId)),
      Pressable(h, { label: copyWords[copy], icon: "link", size: "small", onPress: ShareMessage.PressedCopy() }).attr(
        "aria-live",
        "polite"
      )
    )

export const ShareDialogNoDeps = Html.component({
  name: "ShareDialog",
  props: Schema.Struct({ courseId: CourseId, title: Schema.String }),
  model: ShareModel,
  message: ShareMessage,
  events: ShareEvents,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    details: { query: GetSharedCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    sources: { query: ListSources, args: ({ props }) => ({ courseId: props.courseId }) }
  }
}).make({
  init: () => ({ picked: null, rights: false, state: State.Idle(), copy: "idle" }),
  update: {
    Picked: ($, { value }) => $.evolve({ picked: value, state: State.Idle() }),
    ToggledRights: ($, { checked }) => $.evolve({ rights: checked, state: State.Idle() }),
    PressedShare: ($) => {
      const standing = standingOf($.model, $.queries)
      if (standing === null || $.model.state._tag === "Sharing") return $.model
      const visibility = $.model.picked ?? standing.now
      if (visibility === "public" && !$.model.rights) {
        return $.evolve({ state: State.Refused({ words: RIGHTS_MISSING }) })
      }
      const summary = summaryOf(standing.changes)
      return $.evolve({ state: State.Sharing(), copy: "idle" }).run(
        PublishCourse.make({
          courseId: $.props.courseId,
          visibility,
          rightsConfirmed: $.model.rights,
          ...(summary === "" ? {} : { summary })
        }).pipe(
          Command.match({
            onSuccess: (course) => ShareMessage.Shared({ visibility: course.visibility }),
            onFailure: ({ status }) => ShareMessage.FailedShare({ status })
          })
        )
      )
    },
    Shared: ($, { visibility }) => $.evolve({ state: State.Shared({ visibility }), picked: null, rights: false }),
    FailedShare: ($, { status }) => $.evolve({ state: State.Refused({ words: shareFailureWords(status) }) }),
    PressedCopy: ($) => $.evolve({ copy: "idle" }).run(CopyLink.make({ path: sharePath($.props.courseId) })),
    Copied: ($) => $.evolve({ copy: "copied" }),
    FailedCopy: ($) => $.evolve({ copy: "failed" }),
    PressedClose: ($) => $.emit(ShareEvents.Closed())
  },
  view: (h, model) => {
    const { courseId, title } = h.props
    const { copy, picked, rights, state } = model
    const standing = standingOf(model, h.queries)
    const visibility = picked ?? standing?.now ?? null
    const action =
      standing === null || visibility === null
        ? undefined
        : shareAction(standing.now, visibility, standing.changes.length)
    const sharing = state._tag === "Sharing"
    return Dialog(
      h,
      {
        key: "share",
        open: true,
        title: `Share ${title}`,
        locked: sharing,
        onClose: ShareMessage.PressedClose()
      },
      standing === null
        ? Skeleton(h, { height: 180 })
        : Stack(h, { gap: 4 }).children(
            ChoiceGroup(h, {
              key: "visibility",
              label: "Who can open it",
              value: visibility,
              choices: visibilityChoices,
              disabled: sharing,
              onPick: (value) => ShareMessage.Picked({ value })
            }),
            visibility === "public" &&
              action !== undefined &&
              Checkbox(h, {
                key: "rights",
                label: RIGHTS_WORDS,
                checked: rights,
                disabled: sharing,
                onToggle: (checked) => ShareMessage.ToggledRights({ checked })
              }),
            standing.now !== "private" && visibility !== "private" && LinkRow(h, courseId, copy),
            standing.now !== "private" &&
              visibility !== "private" &&
              standing.changes.length > 0 &&
              News(h, standing.changes),
            state._tag === "Refused" && Text(h).attr("role", "alert").children(state.words)
          ),
      [
        Pressable(h, { label: "Done", onPress: ShareMessage.PressedClose(), disabled: sharing }).key("done"),
        ...(action === undefined
          ? []
          : [
              Pressable(h, {
                label: sharing ? "Sharing" : action,
                emphasis: "primary",
                disabled: sharing,
                onPress: ShareMessage.PressedShare()
              }).key("share")
            ])
      ]
    )
  }
})

export const ShareDialog = ShareDialogNoDeps.pipe(
  Component.provide(Layer.mergeAll(CatalogueLive, ListSources.layer).pipe(Layer.provideMerge(ReadsLive)))
)
