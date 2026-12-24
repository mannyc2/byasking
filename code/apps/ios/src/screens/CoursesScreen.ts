/**
 * Courses: the learner's own, the shared ones anyone can start, and a way to
 * start one of their own. A shared link (`byasking://courses?start=logic`)
 * opens here with that course offered at the top.
 */
import { readAgain } from "@tutor/client/readAgain"
import { Native } from "@effect/ui-native"
import { Pressable, Stack } from "@tutor/design-system/native"
import { CourseId } from "@tutor/domain"
import type { CourseResult } from "@tutor/ui/corpus/logic"
import { CourseBrowser, CourseCard, CourseSearch } from "@tutor/ui/corpus/native"
import { Section } from "@tutor/ui/native"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { BrowseCatalogue, CatalogueLive } from "@tutor/client/courses"
import { courseLinks } from "@tutor/client/routes"
import { go } from "../navigation.ts"
import { IosRoute } from "../routes.ts"
import { PlayHaptic } from "../services/haptics.ts"
import { StartForm } from "./courses/StartForm.ts"
import { browserState, ownCards, results } from "@tutor/client/courseCards"
import { Failure, Loading, Screen } from "./parts.ts"
import { ListCourses, ReadsLive } from "@tutor/client/reads"

const CoursesMessage = UiSchema.TaggedEnum({
  TypedQuery: { query: Schema.String },
  PressedStartOwn: {},
  Started: { courseId: CourseId },
  PressedRetry: {},
  PulledToRefresh: {}
})

const ReadAgain = readAgain("ReadCoursesAgain", ListCourses, BrowseCatalogue)

export const CoursesScreen = Native.component({
  name: "CoursesScreen",
  props: Schema.Struct({ q: Schema.optional(Schema.String), start: Schema.optional(CourseId) }),
  /** The search stays here, not in the route, so typing never opens a new screen. */
  model: Schema.Struct({ query: Schema.String, own: Schema.Boolean, refreshing: Schema.Boolean }),
  message: CoursesMessage,
  queries: {
    mine: { query: ListCourses, args: () => ({}) },
    catalogue: { query: BrowseCatalogue, args: ({ model }) => ({ query: model.query.trim() }) }
  }
})
  .make({
    init: ($) => ({ query: $.props.q ?? "", own: false, refreshing: false }),
    update: {
      TypedQuery: ($, { query }) => $.evolve({ query }),
      PressedStartOwn: ($) => $.evolve({ own: true }),
      Started: ($, { courseId }) => $.run(go(IosRoute.Course({ params: { courseId } }))),
      PressedRetry: ($) => $.run(ReadAgain.make()),
      PulledToRefresh: ($) =>
        $.evolve({ refreshing: true }).run(ReadAgain.make(), PlayHaptic.make({ kind: "select" }).pipe(Command.asNoop))
    },
    view: (h, model) => {
      const { start } = h.props
      const { catalogue, mine } = h.queries
      const refresh = { refreshing: model.refreshing && mine.waiting, onRefresh: CoursesMessage.PulledToRefresh() }
      const frame = Screen(h, { header: "Courses", refresh })
      if (AsyncResult.isFailure(mine)) {
        const { cause, waiting } = mine
        const retry = CoursesMessage.PressedRetry()
        return frame(Failure(h, { cause, what: "your courses", onRetry: retry, retrying: waiting }))
      }
      if (!AsyncResult.isSuccess(mine)) return frame(Loading(h, "Loading your courses.", 6))
      const own = mine.value.courses
      const found: ReadonlyArray<CourseResult> = results(courseLinks, catalogue, own)
      const search = {
        key: "browser",
        query: model.query,
        onQuery: (query: string) => CoursesMessage.TypedQuery({ query })
      }
      const cards = ownCards(courseLinks, own).map(({ key, ...card }) =>
        h.view.key(key).children(CourseCard(h, { ...card, layout: "row" }))
      )
      const onEmit = {
        Started: ({ courseId }: { readonly courseId: CourseId }) => CoursesMessage.Started({ courseId })
      }
      return frame(
        start !== undefined &&
          Section(
            h,
            { title: "Start this course" },
            StartForm(h, { key: `shared:${start}`, props: { start }, onEmit })
          ),
        own.length > 0 && Section(h, { title: "Your courses" }, Stack(h, { gap: 4 }).children(cards)),
        Section(
          h,
          { title: "Courses to start" },
          Stack(h, { gap: 5 }).children(
            CourseSearch(h, search),
            CourseBrowser(h, {
              ...search,
              state: browserState(catalogue, found),
              count: found.length,
              courses: found,
              start: { label: "Start your own course", onPress: CoursesMessage.PressedStartOwn() }
            })
          )
        ),
        // Someone with no course yet sees the form at once; anyone else opens it.
        Section(
          h,
          { title: "Start your own" },
          model.own || own.length === 0
            ? StartForm(h, { key: "own", props: {}, onEmit })
            : Pressable(h, { label: "Start your own course", onPress: CoursesMessage.PressedStartOwn() })
        )
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(CatalogueLive, PlayHaptic.layer).pipe(Layer.provideMerge(ReadsLive))))
