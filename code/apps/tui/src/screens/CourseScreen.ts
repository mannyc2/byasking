import { OpenTui } from "@effect/ui-opentui"
import { ChoiceGroup, LinkBox, Stack, Text } from "@tutor/design-system/tui"
import { CourseId } from "@tutor/domain"
import { CourseHeader, SkillMap } from "@tutor/ui/dashboard/tui"
import { EmptyState, Section } from "@tutor/ui/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { ScreenKeys } from "../keys.ts"
import { GetCourse, ListSources } from "../queries.ts"
import { TuiRoute } from "../routes.ts"
import { courseMap } from "../views/skill.ts"
import { Failure, isBroken, Loading, Screen } from "./parts.ts"

const MapLayout = Schema.Literals(["graph", "outline"])

const Message = UiSchema.TaggedEnum({
  PressedStart: {},
  PickedLayout: { layout: MapLayout },
  PressedToggle: {},
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadCourseAgain", {}, () =>
  Effect.as(Effect.all([GetCourse.invalidate(), ListSources.invalidate()]), Component.noop)
)

const layouts = [
  { value: "graph", label: "Map" },
  { value: "outline", label: "List" }
] as const

/** One course: where the learner is in each skill, the order they build on each other, and the way into a session. */
export const CourseScreen = OpenTui.component({
  name: "CourseScreen",
  props: Schema.Struct({ courseId: CourseId, now: Schema.DateTimeZoned, columns: Schema.Int }),
  model: Schema.Struct({ layout: MapLayout }),
  message: Message,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    sources: { query: ListSources, args: ({ props }) => ({ courseId: props.courseId }) }
  }
}).make({
  init: () => ({ layout: "graph" }),
  update: {
    PressedStart: ($) =>
      $.run(Router.push(TuiRoute, TuiRoute.Session({ params: { courseId: $.props.courseId } })).pipe(Command.asNoop)),
    PickedLayout: ($, { layout }) => $.evolve({ layout }),
    PressedToggle: ($) => $.evolve({ layout: $.model.layout === "graph" ? "outline" : "graph" }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, { layout }) => {
    const { columns, courseId, now } = h.props
    const { course: read, sources } = h.queries
    if (isBroken(read)) {
      const retry = { onRetry: Message.PressedRetry(), retrying: read.waiting }
      return Screen(h, "Course", Failure(h, { ...retry, cause: read.cause, what: "this course" }))
    }
    const loaded = AsyncResult.value(read)
    if (Option.isNone(loaded)) return Screen(h, "Course", Loading(h, "Loading this course.", 6))
    const course = loaded.value
    const texts = Option.getOrElse(AsyncResult.value(sources), () => [])
    return Stack(h, { gap: 8 }).children(
      ScreenKeys(h, "Course", { s: Message.PressedStart(), m: Message.PressedToggle() }),
      CourseHeader(h, {
        title: course.title,
        ...(course.nextSkill === null ? {} : { description: `Next up: ${course.nextSkill.name}.` }),
        viewer: "owner",
        owner: "You",
        visibility: "private",
        version: course.version,
        onStart: Message.PressedStart()
      }),
      Section(
        h,
        { title: "Skills" },
        course.skills.length === 0
          ? EmptyState(h, {
              title: "No skills yet",
              body: "Ask your agent to add the skills this course should teach. They show here once it has."
            })
          : Stack(h, { gap: 4 }).children(
              ChoiceGroup(h, {
                key: "layout",
                label: "Show the skills as",
                layout: "segmented",
                value: layout,
                choices: layouts,
                onPick: (picked) => Message.PickedLayout({ layout: picked })
              }),
              SkillMap(h, {
                key: "map",
                label: `Skills in ${course.title}`,
                layout,
                mode: "view",
                now,
                columns,
                ...courseMap(course, now)
              })
            )
      ),
      texts.length > 0 &&
        Section(
          h,
          { title: "Texts" },
          Stack(h).children(
            texts.map(({ sourceId, title, translator }) =>
              LinkBox(
                h,
                { label: title, href: TuiRoute.Reader.href({ params: { courseId, sourceId } }) },
                Stack(h).children(
                  Text(h, { role: "label" }).children(title),
                  translator !== "" && Text(h, { tone: "quiet" }).children(`Translated by ${translator}`)
                )
              )
            )
          )
        )
    )
  }
})
