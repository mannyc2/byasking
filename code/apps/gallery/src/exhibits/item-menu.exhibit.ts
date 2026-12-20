import * as Ios from "@tutor/design-system/native"
import type { NodeOptions } from "@tutor/design-system/options"
import { Node, Stack, Text } from "@tutor/design-system/web"
import type { ItemMenuOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { ItemMenu } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

interface Thing {
  readonly name: string
  readonly node: NodeOptions<never>
}

const things: Record<ItemMenuOptions<unknown>["made"], Thing> = {
  tutor: {
    name: "the first premise",
    node: { label: "You either know what you seek or you do not.", signal: { link: "link1" } }
  },
  learner: {
    name: "your example",
    node: { label: "Half knowing: the word on the tip of your tongue.", signal: { state: "own" } }
  },
  source: {
    name: "Meno 80d",
    node: { label: "And how will you inquire into a thing when you are wholly ignorant of it?" }
  }
}

const madeOf = <M>(ctx: RenderContext<M>): keyof typeof things => {
  const made = variantValue(ctx.variants, "made", "tutor")
  return made === "learner" || made === "source" ? made : "tutor"
}

const menu = <M>(ctx: RenderContext<M>): ItemMenuOptions<M> => ({
  key: `item:${ctx.instance}`,
  name: things[madeOf(ctx)].name,
  made: madeOf(ctx),
  open: ctx.state === "open",
  onToggle: (open) => ctx.onSync({ state: open ? "open" : "closed" }),
  onPick: () => ctx.onSync({ state: "closed" })
})

export const itemMenuExhibit = defineExhibit({
  id: "item-menu",
  title: "ItemMenu",
  group: "Session",
  kind: "component",
  summary: "What can be done to one thing on the stage, which depends on who put it there.",
  code: ['ItemMenu(h, { key, name: "your example", made: "learner", open, onToggle, onPick }, Node(h, { label }))'],
  variants: [
    {
      key: "made",
      label: "Put there by",
      defaultValue: "tutor",
      options: [
        { value: "tutor", label: "The tutor" },
        { value: "learner", label: "The learner" },
        { value: "source", label: "The source" }
      ]
    }
  ],
  states: [
    {
      id: "closed",
      label: "Closed",
      description: "With a mouse the button shows on hover. On a phone it's always there."
    },
    { id: "open", label: "Open", description: "Arrow keys move, and Escape closes it." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  coversPage: true,
  variantState: "open",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 3 }).children(
      ItemMenu(h, menu(ctx), Node(h, things[madeOf(ctx)].node)),
      Text(h, { role: "small", tone: "muted" }).children("Rest on it, or press Tab, to see its button.")
    ),
  renderNative: (h, ctx) => IosUi.ItemMenu(h, menu(ctx), Ios.Node(h, things[madeOf(ctx)].node))
})
