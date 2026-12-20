/**
 * What opens over the screen. The app's host lifts a box marked `overlay` out
 * of the page and centres it over everything, keeps the keyboard inside the
 * one opened last, and gives it back when that closes. On a host that doesn't
 * know the mark it's a card in the page, which still works.
 */
import * as OpenTui from "@effect/ui-opentui/OpenTui"
import { Effect, Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import type { DialogOptions, PeekOptions, SheetOptions } from "../options/overlay.ts"
import { type ToastOptions, toastTime } from "../options/toast.ts"
import { Pressable } from "./action.ts"
import { OnEscape } from "./keys.ts"
import { attribute, color, helper } from "./theme.ts"

/** How an overlay sits: over the middle of the screen, or down its side with the page still in view. */
export type OverlayPlace = "center" | "side"

/** The prop that asks the host to lift a box over the page. */
export const OVERLAY = "overlay"

const DIALOG_WIDTH = 60
const SHEET_WIDTH = 64

const card = <M>(h: OpenTui.Tags<M>, title: string, place: OverlayPlace) =>
  h.box
    .prop(OVERLAY, place)
    .attr("aria-label", title)
    .title(` ${title} `)
    .style({
      flexDirection: "column",
      border: true,
      borderStyle: "heavy",
      borderColor: color.text,
      titleColor: color.text,
      backgroundColor: color.surface,
      paddingX: 2,
      paddingY: 1,
      rowGap: 1,
      width: place === "side" ? SHEET_WIDTH : DIALOG_WIDTH,
      maxWidth: "100%"
    })

/** Asks before going on. The keyboard starts on the way out, and Escape takes it unless it's working. */
export const Dialog = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: DialogOptions<M>,
  content: OpenTui.NoTextInput<M, R>,
  actions: ReadonlyArray<OpenTui.NoTextInput<M, R>>
) =>
  h.box.key(o.key).children(
    o.open &&
      card(h, o.title, "center").children(
        o.locked !== true && OnEscape(h, o.onClose),
        o.description !== undefined && h.text.style({ fg: color.textQuiet }).children(o.description),
        content,
        h.box.style({ flexDirection: "row", flexWrap: "wrap", columnGap: 2, paddingTop: 1 }).children(
          o.cancel !== undefined && Pressable(h, o.cancel).key("cancel").focused(true),
          actions.map((action, i) => h.box.key(`action-${i}`).children(action))
        )
      )
  )

/** More about what's on the page. It scrolls when there's more than the screen holds. */
export const Sheet = <M, R = never>(h: OpenTui.Tags<M>, o: SheetOptions<M>, content: OpenTui.NoTextInput<M, R>) =>
  h.box.key(o.key).children(
    o.open &&
      card(h, o.title, o.beside === true ? "side" : "center").children(
        OnEscape(h, o.onClose),
        h.scrollbox
          .attr("aria-label", o.title)
          .style({ flexGrow: 1, flexShrink: 1 })
          .children(h.box.style({ flexDirection: "column", paddingRight: 1 }).children(content)),
        Pressable(h, { label: "Close", shortcut: "Escape", onPress: o.onClose }).key("close").focused(true)
      )
  )

/** A closer look at one thing, in a card right under the words that name it. */
export const Peek = <M, R = never>(h: OpenTui.Tags<M>, o: PeekOptions<M>, content: OpenTui.NoTextInput<M, R>) =>
  h.box
    .key(o.key)
    .style({ flexDirection: "column", flexShrink: 0 })
    .children(
      Pressable(h, {
        label: o.label,
        icon: o.open ? "down" : "forward",
        emphasis: "bare",
        onPress: o.onToggle(!o.open)
      }).attr("aria-expanded", String(o.open)),
      o.open &&
        h.box
          .key("card")
          .attr("aria-label", o.title)
          .title(` ${o.title} `)
          .style({
            flexDirection: "column",
            border: true,
            borderStyle: "rounded",
            borderColor: color.lineStrong,
            backgroundColor: color.surface,
            paddingX: 1
          })
          .children(OnEscape(h, o.onToggle(false)), content)
    )

const Elapsed = UiSchema.TaggedEnum({ Elapsed: {} })

/** Sends `Elapsed` once a toast has had its time. Draws nothing. */
export const Countdown = OpenTui.component({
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
      Stream.fromEffect(Effect.as(Effect.sleep(milliseconds), Elapsed.Elapsed()))
    )
  ],
  view: (h) => h.box.style({ position: "absolute", width: 0, height: 0 })
})

/** The key that takes back what a toast reports. */
export const UNDO_KEY = "u"

/** What just happened, on one line at the foot of the screen, with the way back. */
export const Toast = <M>(h: OpenTui.Tags<M>, o: ToastOptions<M>) => {
  const { toast } = o
  if (toast === null) return h.box.key("toast:none").style({ height: 0 })
  const line = (words: string, attributes: number) =>
    h.text.style({ fg: color.onInverse, attributes, flexShrink: 1 }).children(words)
  return h.box
    .key(`toast:${toast.id}`)
    .attr("aria-live", "polite")
    .style({
      flexDirection: "row",
      columnGap: 2,
      paddingX: 1,
      flexShrink: 0,
      backgroundColor: color.inverse
    })
    .children(
      line(toast.text, attribute.bold),
      toast.detail !== undefined && line(toast.detail, attribute.none),
      h.box.style({ flexGrow: 1 }),
      toast.onUndo !== undefined &&
        Pressable(h, { label: "Undo", shortcut: UNDO_KEY, emphasis: "plain", onPress: toast.onUndo }),
      Countdown(helper(h), {
        key: "countdown",
        props: { id: toast.id, milliseconds: toastTime(toast) },
        onEmit: { Elapsed: () => o.onClose }
      })
    )
}
