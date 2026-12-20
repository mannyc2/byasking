/** What opens over the page, on the kit: focus, Escape, presses outside, and the page behind going quiet. */
import { Schema } from "effect"
import { UiSchema, View } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import { Dialog as KitDialog, Drawer, Popover } from "effect/ui/kit"
import type { DialogOptions, PeekOptions, SheetOptions } from "../options/overlay.ts"
import { Pressable } from "./action.ts"
import { text } from "./text.ts"

/**
 * Asks before going on. Focus starts on `cancel`, drawn first, even when the
 * content can take focus too. Without one it starts on the first thing that
 * can be pressed, so put Cancel first in `actions`.
 */
export const Dialog = <M>(
  h: Html.H<M>,
  o: DialogOptions<M>,
  content: View.Content<M, never>,
  actions: ReadonlyArray<View.Content<M, never>>
) => {
  const locked = o.locked === true
  return KitDialog(h, {
    key: o.key,
    props: { open: o.open, disablePointerDismissal: locked },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => (locked ? undefined : o.onClose),
      Settled: () => undefined
    },
    view: (dialog) =>
      dialog
        .portal(h.div)
        ?.children(
          dialog.backdrop(h.div.class("p-scrim")),
          dialog
            .viewport(h.div.class("p-dialog-place"))
            .children(
              dialog
                .popup(h.div.class("p-float p-dialog"))
                .children(
                  dialog.title(text(h.h2, { role: "subheading" })).children(o.title),
                  o.description !== undefined &&
                    dialog.description(text(h.p, { tone: "quiet" })).children(o.description),
                  h.div.class("p-dialog-body").children(content),
                  h.div
                    .class("p-dialog-actions")
                    .children(
                      o.cancel !== undefined && dialog.initialFocus(Pressable(h, o.cancel).key("cancel")),
                      actions
                    )
                )
            )
        ) ?? View.text("")
  })
}

/** A title that takes focus as its overlay opens, so reading starts at the top and not at a button. */
const titleOf = <M>(h: Html.H<M>, role: "subheading" | "label") =>
  text(h.h2, { role }).class("p-overlay-title").attr("tabindex", "-1")

const MEDIUM = 0.55

/** A window this wide leaves room for the page beside a 440 px sheet. */
const ROOM_BESIDE = "(min-width: 900px)"

const RoomMessage = UiSchema.TaggedEnum({ Changed: { wide: Schema.Boolean } })

/**
 * Whether the window has room beside the page. Wide until the browser says,
 * since the server can't know: a sheet is closed when a page first draws.
 */
const Room = Html.component({ name: "SheetRoom", model: Schema.Boolean, message: RoomMessage }).make({
  init: () => true,
  update: { Changed: (_, { wide }) => wide },
  subscriptions: () => [HtmlSubscription.onMediaQuery(ROOM_BESIDE, (wide) => RoomMessage.Changed({ wide }))],
  parts: (_, wide) => ({ wide })
})

/**
 * More, from the foot of a small window or beside the page in a wide one. A
 * `beside` sheet in a narrow window comes from the foot too, over a scrim
 * that keeps focus in it, since there's no page left beside it to use.
 */
export const Sheet = <M>(h: Html.H<M>, o: SheetOptions<M>, content: View.Content<M, never>) =>
  o.beside === true
    ? Room(h, { key: o.key, view: (room) => Drawn(h, "sheet", o, room.wide, content) })
    : Drawn(h, o.key, o, false, content)

const Drawn = <M>(h: Html.H<M>, key: string, o: SheetOptions<M>, beside: boolean, content: View.Content<M, never>) => {
  const sizes = beside ? undefined : o.sizes
  return Drawer(h, {
    key,
    props: {
      open: o.open,
      modal: !beside,
      // Beside the page, pressing the page is using it and not closing the sheet.
      disablePointerDismissal: beside,
      swipeDirection: beside ? "right" : "down",
      ...(sizes === undefined ? {} : { snapPoints: [MEDIUM, 1], snapPoint: sizes.size === "large" ? 1 : MEDIUM })
    },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => o.onClose,
      Settled: () => undefined,
      Snapped: ({ snapPoint }) => sizes?.onResize(snapPoint === 1 ? "large" : "medium")
    },
    view: (drawer) =>
      drawer.portal(h.div)?.children(
        !beside && drawer.backdrop(h.div.class("p-scrim")),
        drawer
          .popup(h.div.class("p-sheet"))
          .attrs({ "data-beside": beside ? "" : undefined, "data-sizes": sizes === undefined ? undefined : "" })
          .children(
            sizes !== undefined && [
              drawer.snapTrigger(h.button.key("grip").class("p-sheet-grip")).attr("aria-label", "Change the height"),
              drawer
                .snapStatus(h.div.key("height").class("p-sr"))
                .children(sizes.size === "large" ? "Full height" : "Half height")
            ],
            h.div
              .class("p-sheet-bar")
              .children(
                drawer.initialFocus(drawer.title(titleOf(h, "subheading"))).children(o.title),
                Pressable(h, { label: "Close", icon: "close", iconOnly: true, emphasis: "bare", onPress: o.onClose })
              ),
            drawer.content(h.div.class("p-sheet-body")).children(content)
          )
      ) ?? View.text("")
  })
}

/** A closer look, next to the words that open it. */
export const Peek = <M>(h: Html.H<M>, o: PeekOptions<M>, content: View.Content<M, never>) =>
  Popover(h, {
    key: o.key,
    props: { open: o.open, sideOffset: 6, collisionPadding: 12 },
    onEmit: {
      RequestedOpen: () => o.onToggle(true),
      RequestedClose: () => o.onToggle(false),
      Settled: () => undefined
    },
    view: (peek) =>
      h.span.children(
        peek
          .trigger({
            element: h.button.class("p-peek-trigger").attr("data-look", o.look ?? "words"),
            openOnHover: o.hover === true,
            delay: 200,
            closeDelay: 150
          })
          .children(o.label),
        peek.portal(h.div)?.children(
          peek.positioner(h.div).children(
            peek.popup(h.div.class("p-float p-peek")).children(
              h.div.class("p-peek-bar").children(
                peek.initialFocus(peek.title(titleOf(h, "label"))).children(o.title),
                // Opened by a mouse resting on it, it closes as the mouse leaves. A press, a key or a finger needs Close.
                peek.openReason !== "trigger-hover" &&
                  Pressable(h, {
                    label: "Close",
                    icon: "close",
                    iconOnly: true,
                    size: "small",
                    emphasis: "bare",
                    onPress: o.onToggle(false)
                  })
              ),
              content
            )
          )
        )
      )
  })
