import { OpenTui } from "@effect/ui-opentui"
import { courseLinks } from "@tutor/client/routes"
import { StartCourseLogic, startCourseParts } from "@tutor/client/startCourse"
import { focusField } from "@tutor/design-system/tui"
import { StartCourse } from "@tutor/ui/corpus/tui"
import { Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"

const FormMessage = UiSchema.TaggedEnum({ AskedForForm: {} })

/** Starting a course. A form the learner asked for takes the keyboard; one that's there by itself waits for them. */
export const StartForm = OpenTui.component(StartCourseLogic, { message: FormMessage }).make({
  update: { AskedForForm: ($) => $.run(focusField("start:blank:goal")) },
  subscriptions: ({ props: { asks = 0 } }) => [
    asks > 0 && Subscription.make("asks", [asks], () => Stream.succeed(FormMessage.AskedForForm()))
  ],
  view: (h, model) => StartCourse(h, startCourseParts(courseLinks, h.props, model, h.queries))
})
