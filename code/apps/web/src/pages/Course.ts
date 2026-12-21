import { ChoiceGroup, NavLink, Row, Stack, TextField } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { CourseHeader, SkillMap } from "@tutor/ui/dashboard/web"
import { EmptyState, Section } from "@tutor/ui/web"
import { type DateTime, Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { GetCourse, ReadsLive } from "../services/queries.ts"
import { courseMap, filteredMap, SkillFilter, skillFilters } from "../services/skillView.ts"
import { Failure, Loading, Screen } from "./parts.ts"

const MapLayout = Schema.Literals(["graph", "outline"])
type MapLayout = typeof MapLayout.Type

const CourseMessage = UiSchema.TaggedEnum({
  PressedStart: {},
  PickedLayout: { layout: MapLayout },
  PickedFilter: { filter: SkillFilter },
  TypedQuery: { query: Schema.String },
  ClearedFilters: {},
  /** The pointer or the keyboard is on a skill, or has left it. */
  Traced: { skill: Schema.NullOr(Schema.String) },
  PressedRetry: {}
})
type CourseMessage = typeof CourseMessage.Type

const CourseModel = Schema.Struct({
  /** `null` until the learner picks: a map on a wide screen. */
  layout: Schema.NullOr(MapLayout),
  filter: SkillFilter,
  query: Schema.String,
  /** The skill whose chain the map lights. */
  traced: Schema.NullOr(Schema.String)
})
type CourseModel = typeof CourseModel.Type

const ReadAgain = Command.make("ReadCourseAgain", {}, () => Effect.as(GetCourse.invalidate(), Component.noop))

const layouts = [
  { value: "graph", label: "Map" },
  { value: "outline", label: "List" }
] as const

const CourseDefinition = Html.component({
  name: "CoursePage",
  props: Schema.Struct({
    courseId: CourseId,
    /** The learner's time, in this browser's zone. `null` while the app is still opening. */
    now: Schema.NullOr(Schema.DateTimeZoned),
    /** A phone's width, where the map is always a list. */
    narrow: Schema.Boolean
  }),
  model: CourseModel,
  message: CourseMessage,
  queries: { course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) } }
})

type H = Html.H<CourseMessage>

/** The map's controls on one line: which skills, a name to find, and map or list. */
const Tools = (
  h: H,
  model: CourseModel,
  { count, layout, narrow }: { count: number; layout: MapLayout; narrow: boolean }
) =>
  Row(h, { gap: 3, wrap: true, justify: "between", align: "center" })
    .class("w-map-tools")
    .children(
      Row(h, { gap: 3, wrap: true, align: "center" }).children(
        ChoiceGroup(h, {
          key: "filter",
          label: "Which skills to show",
          hideLabel: true,
          layout: "segmented",
          value: model.filter,
          choices: skillFilters,
          onPick: (filter) => CourseMessage.PickedFilter({ filter })
        }),
        // A few skills fit in one look, so there's only a search once there are more.
        count > 4 &&
          h.div.class("w-map-find").children(
            TextField(h, {
              key: "find",
              label: "Find a skill",
              hideLabel: true,
              kind: "search",
              placeholder: "Find a skill",
              value: model.query,
              onUpdate: (query) => CourseMessage.TypedQuery({ query })
            })
          )
      ),
      !narrow &&
        ChoiceGroup(h, {
          key: "layout",
          label: "Show the skills as",
          hideLabel: true,
          layout: "segmented",
          value: layout,
          choices: layouts,
          onPick: (picked) => CourseMessage.PickedLayout({ layout: picked })
        })
    )

/** The controls, then the skills that pass them, or a way back to all of them. */
const Skills = (
  h: H,
  model: CourseModel,
  o: {
    readonly layout: MapLayout
    readonly narrow: boolean
    readonly now: DateTime.Zoned
    readonly title: string
    readonly map: ReturnType<typeof courseMap>
  }
) => {
  const shown = filteredMap(o.map, model.filter, model.query)
  return Stack(h, { gap: 4 }).children(
    Tools(h, model, { count: o.map.skills.length, layout: o.layout, narrow: o.narrow }),
    shown.skills.length === 0
      ? EmptyState(h, {
          title: "No skills match",
          body: "Try other words, or show every skill again.",
          action: { label: "Clear filters", emphasis: "plain", onPress: CourseMessage.ClearedFilters() }
        })
      : SkillMap(h, {
          key: "map",
          label: `Skills in ${o.title}`,
          layout: o.layout,
          mode: "view",
          now: o.now,
          ...shown,
          trace: { skill: model.traced, onTrace: (skill) => CourseMessage.Traced({ skill }) }
        })
  )
}

/** One course: where the learner is in each skill, the order they build on each other, and the way into a session. */
export const CoursePage = CourseDefinition.make({
  init: () => ({ layout: null, filter: "all", query: "", traced: null }),
  update: {
    PressedStart: ($) =>
      $.run(Router.push(AppRoute, AppRoute.Session({ params: { courseId: $.props.courseId } })).pipe(Command.asNoop)),
    PickedLayout: ($, { layout }) => $.evolve({ layout, traced: null }),
    PickedFilter: ($, { filter }) => $.evolve({ filter }),
    TypedQuery: ($, { query }) => $.evolve({ query }),
    ClearedFilters: ($) => $.evolve({ filter: "all", query: "" }),
    Traced: ($, { skill }) => ($.model.traced === skill ? $.model : $.evolve({ traced: skill })),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  head: ({ queries }) => [Head.title(AsyncResult.isSuccess(queries.course) ? queries.course.value.title : "Course")],
  view: (h, model) => {
    const { courseId, narrow, now } = h.props
    const here = AppRoute.Course.href({ params: { courseId } })
    const back = { label: "Today", href: AppRoute.Today.href() }
    return AsyncResult.match(h.queries.course, {
      onInitial: () => Screen(h, { title: "Course", back })(Loading(h, "Loading this course.", 6)),
      onFailure: ({ cause, waiting }) =>
        Screen(h, { title: "Course", back })(
          Failure(h, {
            cause,
            what: "this course",
            returnTo: here,
            onRetry: CourseMessage.PressedRetry(),
            retrying: waiting
          })
        ),
      onSuccess: ({ value: course }) => {
        const layout: MapLayout = narrow ? "outline" : (model.layout ?? "graph")
        const map = now === null ? undefined : courseMap(course, now)
        return Stack(h, { gap: 8 }).children(
          CourseHeader(h, {
            title: course.title,
            ...(course.nextSkill === null ? {} : { description: `Next up: ${course.nextSkill.name}.` }),
            viewer: "owner",
            owner: "You",
            visibility: "private",
            version: course.version,
            back,
            onStart: CourseMessage.PressedStart()
          }),
          // Every course listed here is the learner's own, so each can be changed in the studio.
          NavLink(h, { label: "Edit in Studio", href: AppRoute.StudioCourse.href({ params: { courseId } }) }),
          Section(
            h,
            { title: "Skills" },
            course.skills.length === 0
              ? EmptyState(h, {
                  title: "No skills yet",
                  body: "Ask your agent to add the skills this course should teach. They show here once it has."
                })
              : map === undefined || now === null
                ? Loading(h, "Drawing the skill map.", 6)
                : Skills(h, model, { layout, narrow, now, title: course.title, map })
          )
        )
      }
    })
  }
}).pipe(Component.provide(ReadsLive))
