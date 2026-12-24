import type { Shortcut } from "@tutor/design-system/options"
import { grow, Kbd, Row, shortcuts, Span, Stack } from "@tutor/design-system/web"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { defineExhibit } from "../core/define.ts"

const Pressed = UiSchema.TaggedEnum({ Pressed: { id: Schema.String } })

/** One table that binds the keys and fills the list, so the two can't disagree. */
const table = [
  { id: "undo", key: "z", mod: true, label: "Undo" },
  { id: "next", key: "ArrowRight", label: "Next step" },
  { id: "list", key: "?", label: "Show the shortcuts" }
].map(({ id, ...shortcut }) => ({ id, ...shortcut, onPress: Pressed.Pressed({ id }) })) satisfies ReadonlyArray<
  Shortcut<typeof Pressed.Type> & { readonly id: string }
>

const names: Readonly<Record<string, string>> = { z: "Z", ArrowRight: "→" }

/** A page that listens for the keys. It says which one was pressed, and the gallery shows it everywhere. */
const Keys = Html.component({
  name: "Keys",
  props: Schema.Struct({ last: Schema.String }),
  model: Schema.Struct({}),
  message: Pressed,
  events: Pressed
}).make({
  init: () => ({}),
  update: { Pressed: ($, pressed) => $.emit(pressed) },
  subscriptions: () => [shortcuts(table)],
  view: (h) =>
    Stack(h, { gap: 3 }).children(
      table.map(({ id, key, label, mod }) =>
        Row(h, { gap: 3 })
          .key(id)
          .children(
            grow(Span(h)).children(label),
            h.props.last === id && Span(h, { role: "small", tone: "muted" }).children("Pressed"),
            Row(h, { gap: 1 }).children(mod === true && Kbd(h, "Ctrl"), Kbd(h, names[key] ?? key))
          )
      )
    )
})

export const shortcutsExhibit = defineExhibit({
  id: "shortcuts",
  title: "Shortcuts",
  group: "Primitives",
  summary: "Keys that do something. One table binds them and fills the list, so the two can't disagree.",
  code: [
    "subscriptions: () => [shortcuts(table)]",
    "table.map(({ key, label }) => Row(h).children(label, Kbd(h, key)))"
  ],
  states: {
    idle: ["Waiting", "Press one of the keys. They rest while a dialog is open."],
    undo: ["Undo", "Control on most keyboards, and Command on a Mac."],
    next: ["Next step", "A key alone rests while the learner is typing."],
    list: ["Show the list", "The question mark is the usual key for it."]
  },
  mcp: false,
  defaultViewport: "phone",
  renderWeb: (h, ctx) =>
    Keys(h, {
      key: ctx.key("keys"),
      props: { last: ctx.state },
      onEmit: { Pressed: ({ id }) => ctx.to(id) }
    })
})
