import { readAgain } from "@tutor/client/readAgain"
import { courseMap } from "@tutor/client/skill"
import { ChoiceGroup, Stack, Tabs } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { CourseHeader, SkillMap } from "@tutor/ui/dashboard/web"
import { EmptyState } from "@tutor/ui/web"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { GetCourseLearners, LearnersLive, People } from "../course/learners.ts"
import { courseLinks } from "@tutor/client/routes"
import { AppRoute, CourseTab } from "../routes.ts"
import { ShareDialog } from "../studio/share.web.ts"
import { Failure, Loading, rootServed, Screen } from "./parts.ts"
import { GetCourse } from "@tutor/client/reads"
import { ReadsLive } from "../services/live.ts"

const MapLayout = Schema.Literals(["graph", "outline"])
type MapLayout = typeof MapLayout.Type
/** A state in the map's key. */
const Focus = Schema.NullOr(Schema.Literals(["learned", "due", "learning", "locked"]))

const CourseMessage = UiSchema.TaggedEnum({
  PickedTab: { tab: CourseTab },
  PressedStart: {},
  PickedLayout: { layout: MapLayout },
  /** A state in the map's key was pressed, or pressed again to show every skill. */
  Focused: { on: Focus },
  /** The pointer or the keyboard is on a skill, or has left it. */
  Traced: { skill: Schema.NullOr(Schema.String) },
  PressedRetry: {},
  Sharing: { open: Schema.Boolean }
})
type CourseMessage = typeof CourseMessage.Type

const CourseModel = Schema.Struct({
  /** `null` until the learner picks: a map on a wide screen. */
  layout: Schema.NullOr(MapLayout),
  focus: Focus,
  /** The skill whose chain the map lights. */
  traced: Schema.NullOr(Schema.String),
  sharing: Schema.Boolean
})
type CourseModel = typeof CourseModel.Type

const ReadAgain = readAgain("ReadCourseAgain", GetCourse)

const layouts = [
  { value: "graph", label: "Map" },
  { value: "outline", label: "List" }
] as const

const CourseDefinition = Html.component({
  name: "CoursePage",
  props: Schema.Struct({
    courseId: CourseId,
    /** The learner's own side of it, when none is given. */
    tab: Schema.optional(CourseTab),
    /** The learner's time, in this browser's zone. `null` while the app is still opening. */
    now: Schema.NullOr(Schema.DateTimeZoned),
    /** A phone's width, where the map is always a list. */
    narrow: Schema.Boolean
  }),
  model: CourseModel,
  message: CourseMessage,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    learners: { query: GetCourseLearners, args: ({ props }) => ({ courseId: props.courseId }) }
  }
})

type H = Html.H<CourseMessage>

const LayoutPicker = (h: H, layout: MapLayout) =>
  ChoiceGroup(h, {
    key: "layout",
    label: "Show the skills as",
    hideLabel: true,
    layout: "segmented",
    value: layout,
    choices: layouts,
    onPick: (picked) => CourseMessage.PickedLayout({ layout: picked })
  })

/**
 * One course, in two tabs that never mix. Skills is the learner's own: where they are in each, and the way into a
 * session. People is what others see: who's learning it, and who can open it.
 */
export const CoursePage = CourseDefinition.make({
  init: () => ({ layout: null, focus: null, traced: null, sharing: false }),
  update: {
    PressedStart: ($) =>
      $.run(Router.push(AppRoute, AppRoute.Session({ params: { courseId: $.props.courseId } })).pipe(Command.asNoop)),
    // In the address, so a link opens the tab and a reload keeps it.
    PickedTab: ($, { tab }) =>
      $.run(
        Router.replace(
          AppRoute,
          AppRoute.Course({ params: { courseId: $.props.courseId }, search: tab === "skills" ? {} : { tab } })
        ).pipe(Command.asNoop)
      ),
    PickedLayout: ($, { layout }) => $.evolve({ layout, traced: null }),
    Focused: ($, { on }) => $.evolve({ focus: on }),
    Traced: ($, { skill }) => ($.model.traced === skill ? $.model : $.evolve({ traced: skill })),
    PressedRetry: ($) => $.run(ReadAgain.make()),
    Sharing: ($, { open }) => $.evolve({ sharing: open })
  },
  head: ({ queries }) => [Head.title(AsyncResult.isSuccess(queries.course) ? queries.course.value.title : "Course")],
  view: (h, model) => {
    const { courseId, narrow, now, tab = "skills" } = h.props
    const here = AppRoute.Course.href({ params: { courseId } })
    const back = { label: "Courses", href: AppRoute.Courses.href() }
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
        const learners = AsyncResult.isSuccess(h.queries.learners) ? h.queries.learners.value : null
        const layout: MapLayout = narrow ? "outline" : (model.layout ?? "graph")
        const skills = () =>
          course.skills.length === 0
            ? EmptyState(h, { title: "No skills yet", body: "Press Edit to add the skills this course should teach." })
            : now === null
              ? Loading(h, "Drawing the skill map.", 6)
              : SkillMap(
                  h,
                  {
                    key: "map",
                    label: `Skills in ${course.title}`,
                    layout,
                    mode: "view",
                    now,
                    ...courseMap(course, now, courseLinks.skill),
                    next: course.nextSkill?.skillId,
                    focus: { on: model.focus, onFocus: (on) => CourseMessage.Focused({ on }) },
                    trace: { skill: model.traced, onTrace: (skill) => CourseMessage.Traced({ skill }) }
                  },
                  ...(narrow ? [] : [LayoutPicker(h, layout)])
                )
        const people = () =>
          learners === null
            ? Loading(h, "Loading who's learning this.", 4)
            : rootServed(
                People(h, {
                  key: "people",
                  props: { courseId, skills: course.skills.map(({ name, skillId }) => ({ skillId, name })) },
                  onEmit: { Shared: () => CourseMessage.Sharing({ open: true }) }
                })
              )
        return Stack(h, { gap: 6 }).children(
          CourseHeader(h, {
            title: course.title,
            viewer: "owner",
            back,
            editHref: AppRoute.StudioCourse.href({ params: { courseId } }),
            onStart: CourseMessage.PressedStart()
          }),
          Tabs(
            h,
            {
              key: "course",
              label: course.title,
              value: tab,
              tabs: [
                { value: "skills", label: "Skills" },
                {
                  value: "people",
                  label: "People",
                  count: learners === null ? undefined : learners.learners.length || undefined
                }
              ],
              onPick: (picked) => CourseMessage.PickedTab({ tab: picked })
            },
            tab === "skills" ? skills() : people()
          ),
          model.sharing &&
            ShareDialog(h, {
              key: "share",
              props: { courseId, title: course.title },
              onEmit: { Closed: () => CourseMessage.Sharing({ open: false }) }
            })
        )
      }
    })
  }
}).pipe(Component.provide(Layer.mergeAll(ReadsLive, LearnersLive)))
