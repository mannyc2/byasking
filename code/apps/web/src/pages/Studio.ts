import { Pressable, Row, Span, Stack, Tabs } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { EmptyState, ErrorState, Section } from "@tutor/ui/web"
import { Effect, Schema } from "effect"
import type { HttpClient } from "effect/http"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { StudioCorpusPanel } from "../studio/corpusPanel.web.ts"
import { StudioDagEditor } from "../studio/dagEditor.web.ts"
import { StudioPublishPanel } from "../studio/publishPanel.web.ts"
import { StudioCourse, StudioCourses } from "../studio/reads.ts"
import { StudioLive } from "../studio/writes.ts"
import { Failure, Loading, Screen } from "./parts.ts"

const StudioTab = Schema.Literals(["map", "texts", "publish"])
type StudioTab = typeof StudioTab.Type

const tabs = [
  { value: "map", label: "Skill map" },
  { value: "texts", label: "Texts" },
  { value: "publish", label: "Publish" }
] as const

const StudioMessage = UiSchema.TaggedEnum({
  PickedCourse: { courseId: CourseId },
  PressedOtherCourse: {},
  PickedTab: { tab: StudioTab },
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadStudioAgain", {}, () =>
  Effect.as(Effect.all([StudioCourses.invalidate(), StudioCourse.invalidate()]), Component.noop)
)

// SAFETY: the panels read and write through the app's HttpClient, which main.ts provides at the root for every page.
// The design system's Tabs takes a panel that needs nothing, so the requirement is dropped here and met by the root.
const panelOf = <M>(content: View.Content<M, HttpClient.HttpClient>) => content as unknown as View.Content<M, never>

const INTRO = "Build its skill map, add the texts it teaches from, and choose who can open it."

/**
 * Where an owner builds a course: its skill map, its texts, and who can open it. Given no course, it lists the owner's
 * own and builds the one picked, without leaving the page.
 */
export const StudioPage = Html.component({
  name: "StudioPage",
  props: Schema.Struct({ courseId: Schema.optional(CourseId) }),
  model: Schema.Struct({ picked: Schema.NullOr(CourseId), tab: StudioTab }),
  message: StudioMessage,
  queries: {
    courses: { query: StudioCourses, args: ({ props }) => (props.courseId === undefined ? {} : undefined) },
    course: {
      query: StudioCourse,
      args: ({ model, props }) => {
        const courseId = props.courseId ?? model.picked
        return courseId === null ? undefined : { courseId }
      }
    }
  }
})
  .make({
    init: () => ({ picked: null, tab: "map" as const }),
    update: {
      PickedCourse: ($, { courseId }) => $.evolve({ picked: courseId, tab: "map" }),
      PressedOtherCourse: ($) => $.evolve({ picked: null }),
      PickedTab: ($, { tab }) => $.evolve({ tab }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    head: ({ queries }) => [
      Head.title(AsyncResult.isSuccess(queries.course) ? `Studio: ${queries.course.value.title}` : "Studio")
    ],
    view: (h, model) => {
      const courseId = h.props.courseId ?? model.picked
      if (courseId === null) {
        const list = AsyncResult.match(h.queries.courses, {
          onInitial: () => Loading(h, "Loading your courses.", 4),
          onFailure: ({ waiting }) =>
            ErrorState(h, {
              cause: "failed",
              what: "your courses",
              onRetry: StudioMessage.PressedRetry(),
              retrying: waiting
            }),
          onSuccess: ({ value }) =>
            value.courses.length === 0
              ? EmptyState(h, {
                  title: "No courses yet",
                  level: 2,
                  body: "Start a course from Today. It shows here to build."
                })
              : Stack(h, { gap: 3 }).children(
                  value.courses.map((course) =>
                    Row(h, { gap: 3, wrap: true })
                      .key(course.courseId)
                      .children(
                        Pressable(h, {
                          label: course.title,
                          onPress: StudioMessage.PickedCourse({ courseId: course.courseId })
                        }),
                        Span(h, { role: "small", tone: "muted" }).children(
                          course.skills === 1 ? "1 skill" : `${course.skills} skills`
                        )
                      )
                  )
                )
        })
        return Screen(h, { title: "Course studio", description: "Pick one of your courses to build." })(
          Section(h, { title: "Your courses" }, list)
        )
      }
      const other =
        h.props.courseId === undefined
          ? Pressable(h, { label: "Another course", onPress: StudioMessage.PressedOtherCourse() })
          : undefined
      return AsyncResult.match(h.queries.course, {
        onInitial: () => Screen(h, "Course studio", other)(Loading(h, "Loading this course.", 6)),
        onFailure: ({ cause, waiting }) =>
          Screen(
            h,
            "Course studio",
            other
          )(
            Failure(h, {
              cause,
              what: "this course",
              returnTo: AppRoute.Today.href(),
              onRetry: StudioMessage.PressedRetry(),
              retrying: waiting
            })
          ),
        onSuccess: ({ value: course }) => {
          const skills = course.skills.map(({ name, prerequisites, skillId }) => ({ id: skillId, name, prerequisites }))
          const key = `${course.courseId}`
          const panel =
            model.tab === "map"
              ? StudioDagEditor(h, {
                  key: `map-${key}`,
                  props: { map: { courseId: course.courseId, version: course.version, skills } }
                })
              : model.tab === "texts"
                ? StudioCorpusPanel(h, { key: `texts-${key}`, props: { courseId: course.courseId } })
                : StudioPublishPanel(h, { key: `publish-${key}`, props: { courseId: course.courseId, skills } })
          return Screen(
            h,
            { title: course.title, description: INTRO },
            other
          )(
            Tabs(
              h,
              {
                key: "studio",
                label: "Studio",
                value: model.tab,
                tabs,
                onPick: (tab) => StudioMessage.PickedTab({ tab })
              },
              panelOf(panel)
            )
          )
        }
      })
    }
  })
  .pipe(Component.provide(StudioLive))
