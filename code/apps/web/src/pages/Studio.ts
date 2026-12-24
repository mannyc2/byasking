import { SkillMapChange, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { ChoiceGroup, Pressable, Row } from "@tutor/design-system/web"
import { CourseId, Level, SkillId } from "@tutor/domain"
import { SkillMap } from "@tutor/ui/dashboard/web"
import { EmptyState, Section } from "@tutor/ui/web"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { GetCourseLearners, LearnersLive } from "../course/learners.ts"
import { AppRoute } from "../routes.ts"
import { AddText } from "../studio/addText.web.ts"
import { Assistant } from "../studio/assistant.web.ts"
import { applyChanges, latestMap, touchedSkills } from "../studio/mapEdits.logic.ts"
import { StudioSources } from "../studio/reads.ts"
import { ShareDialog } from "../studio/share.web.ts"
import { SkillEditor } from "../studio/skillEditor.web.ts"
import { Texts } from "../studio/texts.web.ts"
import { StudioLive } from "../studio/writes.ts"
import { Failure, Loading, Screen } from "./parts.ts"
import { GetCourse } from "@tutor/client/reads"
import { ReadsLive } from "../services/live.ts"

const MapLayout = Schema.Literals(["graph", "outline"])
type MapLayout = typeof MapLayout.Type

/** The one thing being done over the page. */
const Doing = UiSchema.TaggedEnum({
  /** `null` adds a skill. */
  Skill: { skillId: Schema.NullOr(SkillId) },
  Text: {},
  Share: {}
})
type Doing = typeof Doing.Type

const StudioModel = Schema.Struct({
  /** `null` until the owner picks: a map on a wide screen. */
  layout: Schema.NullOr(MapLayout),
  doing: Schema.NullOr(Doing),
  /** The map as it was last saved here, until the course is read again. */
  saved: Schema.NullOr(SkillMapView),
  /** What the assistant would change, drawn dashed. */
  proposed: Schema.Array(SkillMapChange)
})
type StudioModel = typeof StudioModel.Type

const StudioMessage = UiSchema.TaggedEnum({
  PickedLayout: { layout: MapLayout },
  Began: { doing: Doing },
  Ended: {},
  Saved: { map: SkillMapView },
  Proposed: { changes: Schema.Array(SkillMapChange) },
  PressedRetry: {}
})
type StudioMessage = typeof StudioMessage.Type
type H = Html.H<StudioMessage>

const ReadAgain = Command.make("ReadStudioAgain", {}, () =>
  Effect.as(Effect.all([GetCourse.invalidate(), StudioSources.invalidate()]), Component.noop)
)

const layouts = [
  { value: "graph", label: "Map" },
  { value: "outline", label: "List" }
] as const

/** The map to work on, with whatever's proposed drawn into it. A skill opens its editor once nothing's waiting. */
const Skills = (
  h: H,
  {
    layout,
    map,
    narrow,
    now,
    proposed,
    title
  }: Pick<StudioModel, "proposed"> & {
    readonly layout: MapLayout
    readonly map: SkillMapView
    readonly narrow: boolean
    readonly now: typeof Schema.DateTimeZoned.Type
    readonly title: string
  }
) => {
  const add = Pressable(h, {
    label: "Add skill",
    icon: "plus",
    size: "small",
    onPress: StudioMessage.Began({ doing: Doing.Skill({ skillId: null }) })
  })
  const skills = applyChanges(map.skills, proposed)
  if (skills.length === 0) {
    return EmptyState(h, {
      title: "No skills yet",
      level: 2,
      body: "Ask for some, or add the first one yourself.",
      action: { label: "Add skill", onPress: StudioMessage.Began({ doing: Doing.Skill({ skillId: null }) }) }
    })
  }
  const touched = touchedSkills(map.skills, skills)
  const waiting = proposed.length > 0
  return SkillMap(
    h,
    {
      key: "map",
      label: `Skills in ${title}`,
      layout,
      mode: "editing",
      now,
      skills: skills.map(({ id, name }) => ({
        key: id,
        name,
        state: "in_progress" as const,
        level: Level.make(0),
        due: null,
        own: touched.has(id)
      })),
      edges: skills.flatMap(({ id, prerequisites }) => prerequisites.map((from) => ({ from, to: id }))),
      ...(waiting
        ? { proposed: true }
        : {
            onEdit: (key) => StudioMessage.Began({ doing: Doing.Skill({ skillId: SkillId.make(key) }) })
          })
    },
    ...(narrow
      ? []
      : [
          ChoiceGroup(h, {
            key: "layout",
            label: "Show the skills as",
            hideLabel: true,
            layout: "segmented",
            value: layout,
            choices: layouts,
            onPick: (picked) => StudioMessage.PickedLayout({ layout: picked })
          })
        ]),
    ...(waiting ? [] : [add])
  )
}

/** Where a course is changed: its skills, by asking or by hand, and the texts it teaches from. */
export const StudioPage = Html.component({
  name: "StudioPage",
  props: Schema.Struct({
    courseId: CourseId,
    /** The learner's time, in this browser's zone. `null` while the app is still opening. */
    now: Schema.NullOr(Schema.DateTimeZoned),
    /** A phone's width, where the map is always a list. */
    narrow: Schema.Boolean
  }),
  model: StudioModel,
  message: StudioMessage,
  queries: {
    course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) },
    learners: { query: GetCourseLearners, args: ({ props }) => ({ courseId: props.courseId }) },
    sources: { query: StudioSources, args: ({ props }) => ({ courseId: props.courseId }) }
  }
})
  .make({
    init: () => ({ layout: null, doing: null, saved: null, proposed: [] }),
    update: {
      PickedLayout: ($, { layout }) => $.evolve({ layout }),
      Began: ($, { doing }) => $.set({ ...$.model, doing }),
      Ended: ($) => $.set({ ...$.model, doing: null }),
      Saved: ($, { map }) => $.set({ ...$.model, saved: map }),
      Proposed: ($, { changes }) => $.evolve({ proposed: changes }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    head: ({ queries }) => [
      Head.title(AsyncResult.isSuccess(queries.course) ? `Edit ${queries.course.value.title}` : "Edit course")
    ],
    view: (h, model) => {
      const { courseId, narrow, now } = h.props
      const back = { label: "Back to the course", href: AppRoute.Course.href({ params: { courseId } }) }
      return AsyncResult.match(h.queries.course, {
        onInitial: () => Screen(h, { title: "Edit course", back })(Loading(h, "Loading this course.", 6)),
        onFailure: ({ cause, waiting }) =>
          Screen(h, { title: "Edit course", back })(
            Failure(h, {
              cause,
              what: "this course",
              returnTo: AppRoute.StudioCourse.href({ params: { courseId } }),
              onRetry: StudioMessage.PressedRetry(),
              retrying: waiting
            })
          ),
        onSuccess: ({ value: course }) => {
          const map = latestMap(course, model.saved)
          const mine = AsyncResult.isSuccess(h.queries.learners) && h.queries.learners.value.mine
          const { doing, proposed } = model
          const close = { Closed: () => StudioMessage.Ended() }
          const share = Pressable(h, {
            label: "Share",
            icon: "share",
            onPress: StudioMessage.Began({ doing: Doing.Share() })
          })
          const skills =
            now === null
              ? Loading(h, "Drawing the skill map.", 6)
              : Skills(h, {
                  layout: narrow ? "outline" : (model.layout ?? "graph"),
                  map,
                  narrow,
                  now,
                  proposed,
                  title: course.title
                })
          const assistant = Assistant(h, {
            key: "assistant",
            props: { map },
            onEmit: {
              Proposed: ({ changes }) => StudioMessage.Proposed({ changes }),
              Saved: ({ map: saved }) => StudioMessage.Saved({ map: saved })
            }
          })
          return Screen(h, { title: `Edit ${course.title}`, back }, mine ? Row(h).children(share) : undefined)(
            // A phone's map is a long list, so asking comes before it there.
            h.div.class("w-studio").children(...(narrow ? [assistant, skills] : [skills, assistant])),
            mine &&
              Section(
                h,
                { title: "Texts", detail: "What the tutor teaches from, and cites." },
                Texts(h, {
                  courseId,
                  sources: h.queries.sources,
                  onAdd: StudioMessage.Began({ doing: Doing.Text() }),
                  onRetry: StudioMessage.PressedRetry()
                })
              ),
            doing?._tag === "Skill" &&
              SkillEditor(h, {
                key: `skill-${doing.skillId ?? ""}`,
                props: { map, skillId: doing.skillId },
                onEmit: { ...close, Saved: ({ map: saved }) => StudioMessage.Saved({ map: saved }) }
              }),
            doing?._tag === "Text" && AddText(h, { key: "text", props: { courseId }, onEmit: close }),
            doing?._tag === "Share" &&
              ShareDialog(h, { key: "share", props: { courseId, title: course.title }, onEmit: close })
          )
        }
      })
    }
  })
  .pipe(Component.provide(Layer.mergeAll(ReadsLive, LearnersLive, StudioLive)))
