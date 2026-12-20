import { OpenTui } from "@effect/ui-opentui"
import { PageScroll } from "@tutor/ui/dashboard/tui"
import { Schema } from "effect"
import type { View } from "effect/ui"

const FrameComponent = OpenTui.component({
  name: "Frame",
  props: Schema.Struct({ covered: Schema.Boolean, fills: Schema.Boolean }),
  model: Schema.Null,
  message: Schema.Never,
  slots: ["screen"]
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.box
      .prop("visible", !h.props.covered)
      .style({ flexDirection: "column", flexGrow: 1, flexShrink: 1 })
      .children(h.props.fills ? h.slots.screen : PageScroll(h, h.slots.screen))
})

type Helper = View.HelperBase<never, unknown>

export interface FrameOptions {
  /** Another screen is over it. */
  readonly covered: boolean
  /** It takes the height there is and scrolls inside itself, as a session does. Any other screen is a page. */
  readonly fills: boolean
}

const framed = (s: Helper, props: FrameOptions, screen: View.Element<never, never>) =>
  FrameComponent(s, { key: "frame", props, slots: { screen } })

/**
 * One screen of the stack. Covered by another it's hidden and not gone, so going back finds it as it was left, and it
 * hears no keys meanwhile.
 *
 * SAFETY: a slot's content goes through untouched, so what the screen needs is still what the frame needs. Nine
 * screens' worth of it is more than the compiler can follow through a slot, so it's written once for none and said
 * here for all.
 */
export const Frame = framed as unknown as <C extends View.Content<never, unknown>>(
  s: Helper,
  props: FrameOptions,
  screen: C
) => View.Child<never, View.Requirements<C>>
