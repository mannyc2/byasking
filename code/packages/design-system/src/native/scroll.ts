import * as Native from "@effect/ui-native/Native"
import * as AccessibilityInfo from "@effect/ui-native/kit/AccessibilityInfo"
import { Schema, Stream } from "effect"
import { Subscription } from "effect/ui"
import type { AnnounceOptions, ScrollOptions } from "../options/scroll.ts"
import { kitHelper } from "./theme.ts"

/** Content that scrolls inside the screen. */
export const Scroll = <M>(h: Native.Tags<M>, o: ScrollOptions) =>
  h.scroll.props({ accessibilityLabel: o.label, horizontal: o.axis === "across" }).style({ flexShrink: 1 })

/** iOS has no live regions: a view has to ask VoiceOver to speak. Draws nothing. */
export const Announcer = Native.component({
  name: "Announcer",
  props: Schema.Struct({ text: Schema.String, urgent: Schema.Boolean }),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  subscriptions: ({ props: { text, urgent } }) => [
    text !== "" &&
      Subscription.make("announce", [text, urgent], () =>
        Stream.fromEffectDrain(
          AccessibilityInfo.announce(text, urgent ? { priority: "high" } : { queue: true, priority: "default" })
        )
      )
  ],
  // Out of the flow, so it takes none of its parent's gap.
  view: (h) => h.view.style({ position: "absolute" })
})

/** A change only VoiceOver reads. */
export const Announce = <M>(h: Native.Tags<M>, o: AnnounceOptions) =>
  Announcer(kitHelper(h), {
    ...(o.key === undefined ? {} : { key: o.key }),
    props: { text: o.text, urgent: o.urgent ?? false }
  })
