/**
 * Session primitives: the pieces that turn a stage into a conversation
 * without a chat panel. The tutor's words are `Caption`s on the stage, the
 * learner answers on the stage or in an `AskBar` that only waits, a stated
 * guess is a `Guess` with a Change, every item on the stage carries the same
 * `ItemActions` menu, and `StepDots` replay earlier beats.
 */
import type { Html } from "effect/ui/html"
import { Menu } from "effect/ui/kit"
import { Pressable } from "./action.ts"
import { decorator } from "./layout.ts"

/**
 * The tutor's words, set on the stage in the reading face and centred under
 * the picture they describe. `ask` sets the question the tutor is waiting
 * on: the same face, heavier. Children may hold `Mark`s that light the
 * matching parts of the picture.
 */
export const caption = decorator<{ readonly ask?: boolean }>((el, o = {}) =>
  el.class("p-caption").attr("data-ask", o.ask === true ? "" : undefined)
)
export const Caption = <M>(h: Html.H<M>, o: { readonly ask?: boolean } = {}) => caption(h.p, o)

/**
 * A guess the tutor states instead of asking: "I read your example as half
 * knowing." The learner corrects it right there with Change.
 */
export const Guess = <M>(
  h: Html.H<M>,
  o: { readonly text: string; readonly onChange: M; readonly changeLabel?: string }
) =>
  h.p.class("p-guess").children(
    h.span.children(o.text),
    h.button
      .class("p-guess-change")
      .attr("type", "button")
      .on("click", o.onChange)
      .children(o.changeLabel ?? "Change")
  )

/**
 * Wraps one thing on the stage so its `ItemActions` trigger can sit in its
 * corner. The trigger shows on hover, on focus, and while its menu is open;
 * on touch screens it always shows.
 */
export const item = decorator<{ readonly open?: boolean }>((el, o = {}) =>
  el.class("p-item").attr("data-open", o.open === true ? "" : undefined)
)
export const Item = <M>(h: Html.H<M>, o: { readonly open?: boolean } = {}) => item(h.div, o)

export interface ItemAction {
  readonly value: string
  readonly label: string
}

/** The same three actions on every item. "Why" is an action, never a label on every tile. */
export const itemActions: ReadonlyArray<ItemAction> = [
  { value: "why", label: "Why the tutor thinks this" },
  { value: "not-meant", label: "Not what I meant" },
  { value: "remove", label: "Remove" }
]

/**
 * An item's menu, built on effect/ui's kit Menu (focus, arrow keys,
 * typeahead, Escape, outside press). The trigger is a small "···" button;
 * `label` names the item for screen readers ("Actions for Half knowing").
 */
export const ItemActions = <M>(
  h: Html.H<M>,
  o: {
    /** Stable and unique among siblings. */
    readonly key: string
    readonly label: string
    readonly open: boolean
    readonly actions?: ReadonlyArray<ItemAction>
    readonly onOpen: M
    readonly onClose: M
    readonly onPick: (value: string) => M
  }
) => {
  const actions = o.actions ?? itemActions
  return Menu(h, {
    key: o.key,
    props: { open: o.open, items: actions, side: "bottom", align: "end", sideOffset: 6 },
    onEmit: (event) => {
      switch (event._tag) {
        case "RequestedOpen":
          return o.onOpen
        case "RequestedClose":
          return o.onClose
        case "Picked":
          return o.onPick(event.value)
        default:
          return undefined
      }
    },
    view: (menu) =>
      h.span
        .class("p-item-actions")
        .children(
          menu
            .trigger({ element: h.button.class("p-item-trigger").attr("aria-label", o.label) })
            .children(h.span.attr("aria-hidden", "true").children("···")),
          menu
            .positioner(h.div.class("p-menu-positioner"))
            .children(
              menu
                .popup(h.div.class("p-menu"))
                .children(
                  actions.map(({ value, label }) =>
                    menu.item({ element: h.div.class("p-menu-item"), value }).children(label)
                  )
                )
            )
        )
  })
}

/**
 * The beats of a scene as dots on a line. Past beats are filled, the
 * current one is larger; pressing a dot replays that beat on the stage.
 */
export const StepDots = <M>(
  h: Html.H<M>,
  o: {
    readonly count: number
    readonly current: number
    readonly label: string
    readonly onStep: (index: number) => M
  }
) =>
  h.ol
    .class("p-dots")
    .attr("aria-label", o.label)
    .children(
      Array.from({ length: o.count }, (_, i) =>
        h.li.key(`dot-${i}`).children(
          h.button
            .class("p-dot")
            .attr("type", "button")
            .attr("data-state", i < o.current ? "past" : i === o.current ? "current" : undefined)
            .attr("aria-current", i === o.current ? "step" : undefined)
            .attr("aria-label", `Step ${i + 1} of ${o.count}`)
            .on("click", o.onStep(i))
        )
      )
    )

/**
 * A box that only waits for the learner to type. It never opens a chat:
 * what is sent becomes part of the stage. Send is plain until there's text.
 */
export const AskBar = <M>(
  h: Html.H<M>,
  o: {
    readonly label: string
    readonly value: string
    readonly placeholder: string
    readonly onUpdate: (value: string) => M
    readonly onSubmit: M
  }
) =>
  h.form
    .class("p-askbar")
    .attr("aria-label", o.label)
    .on("submit", o.onSubmit)
    .children(
      h.input
        .class("p-input")
        .attr("aria-label", o.label)
        .attr("placeholder", o.placeholder)
        .attr("autocomplete", "off")
        .value(o.value)
        .on("input", ({ value }) => o.onUpdate(value)),
      Pressable(h, { type: "submit", emphasis: o.value.trim() === "" ? "plain" : "primary" }).children("Send")
    )
