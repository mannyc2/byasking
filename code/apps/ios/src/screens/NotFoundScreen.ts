/** A link to somewhere the app doesn't have. */
import { Native } from "@effect/ui-native"
import { EmptyState } from "@tutor/ui/native"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { goBack, swap } from "../navigation.ts"
import { IosRoute } from "../routes.ts"
import { Screen } from "./parts.ts"

const NotFoundMessage = UiSchema.TaggedEnum({ PressedBack: {}, PressedToday: {} })
type NotFoundMessage = typeof NotFoundMessage.Type

export const NotFoundScreen = Native.component({
  name: "NotFoundScreen",
  props: Schema.Struct({ path: Schema.String }),
  model: Schema.Null,
  message: NotFoundMessage
}).make({
  init: () => null,
  update: {
    PressedBack: ($) => $.run(goBack()),
    PressedToday: ($) => $.run(swap(IosRoute.Today()))
  },
  view: (h) =>
    Screen<NotFoundMessage>(h, { header: "Not here", onBack: NotFoundMessage.PressedBack() })(
      EmptyState(h, {
        title: "There's nothing at this link",
        level: 2,
        body: `The app has no screen at ${h.props.path === "" ? "that address" : `/${h.props.path}`}. It may have moved, or the link may be cut short.`,
        action: { label: "Today's reviews", onPress: NotFoundMessage.PressedToday() }
      })
    )
})
