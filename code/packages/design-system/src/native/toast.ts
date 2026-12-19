/** What just happened, with Undo. */
import * as Native from "@effect/ui-native/Native"
import * as AccessibilityInfo from "@effect/ui-native/kit/AccessibilityInfo"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { Effect, Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { type ToastOptions, toastTime } from "../options/toast.ts"
import { radius, space } from "../tokens.ts"
import { pressedStyle } from "./action.ts"
import { Announce } from "./scroll.ts"
import { color, kitHelper, textStyle } from "./theme.ts"

const Elapsed = UiSchema.TaggedEnum({ Elapsed: {} })

/** VoiceOver has to read the toast and then find Undo, so it gets this many times as long. */
const VOICE_OVER_TIMES = 3

/** Sends `Elapsed` once a toast has had its time. Draws nothing. */
export const Countdown = Native.component({
  name: "Countdown",
  props: Schema.Struct({ id: Schema.String, milliseconds: Schema.Finite }),
  model: Schema.Null,
  message: Elapsed,
  events: Elapsed
}).make({
  init: () => null,
  update: { Elapsed: ($) => $.emit(Elapsed.Elapsed()) },
  subscriptions: ({ props: { id, milliseconds } }) => [
    Subscription.make("countdown", [id, milliseconds], () =>
      Stream.fromEffect(
        AccessibilityInfo.isEnabled("screenReader").pipe(
          Effect.flatMap((speaking) => Effect.sleep(speaking ? milliseconds * VOICE_OVER_TIMES : milliseconds)),
          Effect.as(Elapsed.Elapsed())
        )
      )
    )
  ],
  // Out of the flow, so it takes none of its parent's gap.
  view: (h) => h.view.style({ position: "absolute" })
})

/** Sits at the foot of the view it's drawn in, above what `above` leaves room for. */
export const Toast = <M>(h: Native.Tags<M>, o: ToastOptions<M>) => {
  const { toast } = o
  if (toast === null) return Announce(h, { text: "" })
  const line = (words: string, look: Native.TextStyle) =>
    h.text.style({ ...look, color: color.onInverse }).children(words)
  return h.view
    .key(`toast:${toast.id}`)
    .style({
      position: "absolute",
      left: space[4],
      right: space[4],
      bottom: (o.above ?? 0) + space[4],
      flexDirection: "row",
      alignItems: "center",
      gap: space[5],
      minHeight: 52,
      paddingVertical: space[2],
      paddingLeft: space[4],
      paddingRight: space[2],
      borderRadius: radius[2],
      backgroundColor: color.inverse
    })
    .children(
      h.view
        .style({ flexGrow: 1, flexShrink: 1, paddingVertical: space[1] })
        .children(line(toast.text, textStyle.label), toast.detail !== undefined && line(toast.detail, textStyle.small)),
      toast.onUndo !== undefined &&
        KitPressable(h, { onPress: toast.onUndo, props: { pressedStyle, hitSlop: { top: 4, bottom: 4 } } })
          .props({ role: "button", accessible: true, accessibilityLabel: "Undo" })
          .style({
            minHeight: 36,
            justifyContent: "center",
            paddingHorizontal: space[3],
            borderWidth: 1,
            borderColor: color.textMuted,
            borderRadius: radius[1]
          })
          .children(line("Undo", textStyle.label)),
      Announce(h, { text: toast.detail === undefined ? toast.text : `${toast.text}. ${toast.detail}` }),
      Countdown(kitHelper(h), {
        props: { id: toast.id, milliseconds: toastTime(toast) },
        onEmit: { Elapsed: () => o.onClose }
      })
    )
}
