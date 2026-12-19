import type { DueReview } from "@tutor/core/views"
import { Heading, Stack, stack, Text } from "@tutor/design-system/web"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { GetDueReviews, ListCourses, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Page } from "./parts.ts"

const reviews = (h: Html.H<never>, title: string, due: ReadonlyArray<DueReview>) =>
  due.length > 0 &&
  stack(h.section, { gap: 3 }).children(
    Heading(h, 2).children(title),
    stack(h.ul.class("t-list").attr("aria-label", title), { gap: 2 }).children(
      due.map((review) =>
        h.li
          .key(`${review.courseId}:${review.skillId}`)
          .children(
            h.a.attr("href", AppRoute.Course.href({ params: { courseId: review.courseId } })).children(review.name)
          )
      )
    )
  )

/** What's due for review, and the learner's courses. */
export const Today = Html.component({
  name: "Today",
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({}),
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    due: { query: GetDueReviews, args: () => ({}) }
  }
})
  .make({
    init: () => ({}),
    update: {},
    head: () => [Head.title("Today")],
    view: (h) =>
      Page(
        h,
        "Today"
      )(
        AsyncResult.match(h.queries.courses, {
          onInitial: () => Loading(h, "Loading your courses."),
          onFailure: ({ cause }) => Failure(h, cause, "/"),
          onSuccess: ({ value: { courses } }) =>
            courses.length === 0
              ? Text(h).children("You have no courses yet. Ask your agent to start one.")
              : Stack(h, { gap: 6 }).children(
                  AsyncResult.isSuccess(h.queries.due) &&
                    Stack(h, { gap: 6 }).children(
                      reviews(h, "Due now", h.queries.due.value.dueNow),
                      reviews(h, "Due later today", h.queries.due.value.dueLaterToday)
                    ),
                  stack(h.section, { gap: 3 }).children(
                    Heading(h, 2).children("Your courses"),
                    stack(h.ul.class("t-list").attr("aria-label", "Your courses"), { gap: 3 }).children(
                      courses.map((course) =>
                        h.li
                          .key(course.courseId)
                          .children(
                            h.a
                              .attr("href", AppRoute.Course.href({ params: { courseId: course.courseId } }))
                              .children(course.title),
                            course.nextSkill !== null &&
                              Text(h, { role: "small", tone: "muted" }).children(`Next: ${course.nextSkill.name}`)
                          )
                      )
                    )
                  )
                )
        })
      )
  })
  .pipe(Component.provide(ReadsLive))
