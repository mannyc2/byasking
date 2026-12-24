/**
 * One course: its header with the way into a session, and its skills as a
 * map or a list, picked with the system's segmented control. A skill opens
 * its own screen; the session opens over the tabs.
 */
import { readAgain } from "@tutor/client/readAgain"
import { Native } from "@effect/ui-native"
import { Segmented } from "@effect/ui-native/kit"
import { Stack } from "@tutor/design-system/native"
import { CourseId } from "@tutor/domain"
import { CourseHeader, SkillMap } from "@tutor/ui/dashboard/native"
import { EmptyState, Section } from "@tutor/ui/native"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { go, goBack } from "../navigation.ts"
import { courseMap } from "@tutor/client/skill"
import { courseLinks } from "@tutor/client/routes"
import { IosRoute } from "../routes.ts"
import { PlayHaptic } from "../services/haptics.ts"
import { Failure, Loading, Screen } from "./parts.ts"
import { GetCourse, ReadsLive } from "@tutor/client/reads"

const MapLayout = Schema.Literals(["graph", "outline"])
type MapLayout = typeof MapLayout.Type

const LAYOUTS: ReadonlyArray<MapLayout> = ["graph", "outline"]

const CourseMessage = UiSchema.TaggedEnum({
  PressedStart: {},
  PickedLayout: { layout: MapLayout },
  PressedRetry: {},
  PressedBack: {},
  PulledToRefresh: {}
})

const ReadAgain = readAgain("ReadCourseAgain", GetCourse)

const headerWords = (next: string | undefined, due: number) => {
  const dueWords =
    due === 0 ? undefined : due === 1 ? "1 skill is due for review." : `${due} skills are due for review.`
  const nextWords = next === undefined ? undefined : `Next up: ${next}.`
  return [nextWords, dueWords].filter((words) => words !== undefined).join(" ")
}

export const CourseScreen = Native.component({
  name: "CourseScreen",
  props: Schema.Struct({ courseId: CourseId, now: Schema.NullOr(Schema.DateTimeZoned) }),
  /** A phone is narrow, so the list is the first look; the map is a tap away. */
  model: Schema.Struct({ layout: MapLayout, refreshing: Schema.Boolean }),
  message: CourseMessage,
  queries: { course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) } }
})
  .make({
    init: () => ({ layout: "outline", refreshing: false }),
    update: {
      PressedStart: ($) =>
        $.run(
          go(IosRoute.Session({ params: { courseId: $.props.courseId } })),
          PlayHaptic.make({ kind: "select" }).pipe(Command.asNoop)
        ),
      PickedLayout: ($, { layout }) =>
        $.evolve({ layout }).run(PlayHaptic.make({ kind: "select" }).pipe(Command.asNoop)),
      PressedRetry: ($) => $.run(ReadAgain.make()),
      PressedBack: ($) => $.run(goBack()),
      PulledToRefresh: ($) => $.evolve({ refreshing: true }).run(ReadAgain.make())
    },
    view: (h, model) => {
      const { now } = h.props
      const { course: read } = h.queries
      const refresh = { refreshing: model.refreshing && read.waiting, onRefresh: CourseMessage.PulledToRefresh() }
      const chrome = { onBack: CourseMessage.PressedBack(), refresh }
      return AsyncResult.match(read, {
        onInitial: () => Screen(h, { header: "Course", ...chrome })(Loading(h, "Loading this course.", 6)),
        onFailure: ({ cause, waiting }) =>
          Screen(h, { header: "Course", ...chrome })(
            Failure(h, { cause, what: "this course", onRetry: CourseMessage.PressedRetry(), retrying: waiting })
          ),
        onSuccess: ({ value: course }) => {
          const map = now === null ? undefined : courseMap(course, now, courseLinks.skill)
          const due = map === undefined ? 0 : map.skills.filter(({ state }) => state === "due").length
          const description = headerWords(course.nextSkill?.name, due)
          const picker = Segmented(h, {
            props: { segments: ["Map", "List"], selected: LAYOUTS.indexOf(model.layout) },
            onChange: ({ index }) => CourseMessage.PickedLayout({ layout: LAYOUTS[index] ?? "outline" })
          }).props({ accessibilityLabel: "Show the skills as" })
          const skills =
            course.skills.length === 0
              ? EmptyState(h, {
                  title: "No skills yet",
                  body: "Ask your agent to add the skills this course should teach. They show here once it has."
                })
              : map === undefined || now === null
                ? Loading(h, "Drawing the skill map.", 6)
                : Stack(h, { gap: 4 }).children(
                    picker,
                    SkillMap(h, {
                      key: "map",
                      label: `Skills in ${course.title}`,
                      layout: model.layout,
                      mode: "view",
                      now,
                      ...map
                    })
                  )
          return Screen(h, { header: null, ...chrome })(
            CourseHeader(h, {
              title: course.title,
              ...(description === "" ? {} : { description }),
              viewer: "owner",
              onStart: CourseMessage.PressedStart()
            }),
            Section(h, { title: "Skills" }, skills)
          )
        }
      })
    }
  })
  .pipe(Component.provide(Layer.mergeAll(ReadsLive, PlayHaptic.layer)))
